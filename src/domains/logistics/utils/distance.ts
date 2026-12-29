import { centsToDecimal, decimalToCents } from "../../orders/utils/money";
import type { ReturnPolicyType } from "../../../Infrastructure/postgres-sequelize/models/ReturnRequests";

const EARTH_RADIUS_METERS = 6_371_000;

export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Haversine straight-line distance between two WGS84 coordinates, rounded to
 * the nearest integer meter. Explicitly labeled as straight-line pending a
 * road-routing provider decision from the CTO.
 */
export function calculateHaversineMeters(from: Coordinates, to: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0, Math.round(EARTH_RADIUS_METERS * c));
}

/**
 * Computes delivery fee = distanceMeters * ratePerMeter using integer arithmetic
 * scaled to micro-units (1e-6) so small per-meter rates (e.g. "0.005" ETB/m)
 * never suffer floating-point drift. Rounded half-up to 2 decimal places (cents).
 */
export function calculateDeliveryFee(distanceMeters: number, ratePerMeter: string): string {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(ratePerMeter.trim());
  if (!match) {
    throw new Error(`Invalid rate_per_meter decimal value: "${ratePerMeter}"`);
  }
  const whole = BigInt(match[1]);
  const frac = BigInt((match[2] ?? "").padEnd(6, "0"));
  const rateMicros = whole * 1_000_000n + frac; // units of 1e-6 currency

  // totalMicros = distanceMeters * rateMicros
  // 1 cent = 10,000 micros (1e-2 / 1e-6)
  const totalMicros = BigInt(Math.max(0, Math.round(distanceMeters))) * rateMicros;
  const cents = (totalMicros + 5_000n) / 10_000n;
  return centsToDecimal(cents);
}

export interface RefundCalculationInput {
  orderAmount: string;
  policyType: ReturnPolicyType;
  penaltyAmount?: string | null;
  penaltyPercent?: string | null;
  resellerCommissionAmount?: string | null;
}

export interface RefundCalculationResult {
  allowed: boolean;
  orderAmount: string;
  penaltyAmount: string;
  resellerCommissionDeducted: string;
  refundAmount: string;
}

/**
 * Exact cent-safe refund calculation enforcing CTO business rules:
 * - `no_return`: refund disallowed (0.00).
 * - `free_return`: penalty is 0.00; exact reseller commission deducted if applicable.
 * - `penalty_return`: fixed penalty_amount or penalty_percent deducted, plus exact
 *   reseller commission deducted if applicable.
 * - Never returns a negative refund amount (clamped at 0.00).
 */
export function calculateRefundBreakdown(
  input: RefundCalculationInput,
): RefundCalculationResult {
  const orderCents = decimalToCents(input.orderAmount);
  const commissionCents = input.resellerCommissionAmount
    ? decimalToCents(input.resellerCommissionAmount)
    : 0n;

  if (input.policyType === "no_return") {
    return {
      allowed: false,
      orderAmount: centsToDecimal(orderCents),
      penaltyAmount: "0.00",
      resellerCommissionDeducted: "0.00",
      refundAmount: "0.00",
    };
  }

  let penaltyCents = 0n;
  if (input.policyType === "penalty_return") {
    if (input.penaltyAmount && input.penaltyAmount.trim() !== "") {
      penaltyCents = decimalToCents(input.penaltyAmount);
    } else if (input.penaltyPercent && input.penaltyPercent.trim() !== "") {
      const pctMatch = /^(\d+)(?:\.(\d{1,2}))?$/.exec(input.penaltyPercent.trim());
      if (!pctMatch) {
        throw new Error(`Invalid penalty_percent: "${input.penaltyPercent}"`);
      }
      const bps = BigInt(pctMatch[1]) * 100n + BigInt((pctMatch[2] ?? "").padEnd(2, "0"));
      penaltyCents = (orderCents * bps + 5_000n) / 10_000n;
    }
  }

  // Clamp deductions cleanly without ever producing a negative refund or double-deducting.
  const effectivePenaltyCents = penaltyCents > orderCents ? orderCents : penaltyCents;
  const remainingAfterPenalty = orderCents - effectivePenaltyCents;
  const effectiveCommissionDeducted =
    commissionCents > remainingAfterPenalty ? remainingAfterPenalty : commissionCents;
  const refundCents = remainingAfterPenalty - effectiveCommissionDeducted;

  return {
    allowed: true,
    orderAmount: centsToDecimal(orderCents),
    penaltyAmount: centsToDecimal(effectivePenaltyCents),
    resellerCommissionDeducted: centsToDecimal(effectiveCommissionDeducted),
    refundAmount: centsToDecimal(refundCents),
  };
}
