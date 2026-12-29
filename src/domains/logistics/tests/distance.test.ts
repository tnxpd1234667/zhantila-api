import {
  calculateDeliveryFee,
  calculateHaversineMeters,
  calculateRefundBreakdown,
} from "../utils/distance";
import { calculateCommissionAmount } from "../../reseller/services/reseller.service";

describe("M5 Logistics & Reseller math utilities", () => {
  it("computes Haversine distance in integer meters", () => {
    // Addis Ababa Bole to Meskel Square ~3.5-4.5 km
    const meters = calculateHaversineMeters(
      { lat: 8.9806, lng: 38.7578 },
      { lat: 9.0108, lng: 38.7613 },
    );
    expect(Number.isInteger(meters)).toBe(true);
    expect(meters).toBeGreaterThan(3000);
    expect(meters).toBeLessThan(4000);
    expect(
      calculateHaversineMeters({ lat: 9.0, lng: 38.75 }, { lat: 9.0, lng: 38.75 }),
    ).toBe(0);
  });

  it("computes delivery fees with exact decimal-safe arithmetic", () => {
    expect(calculateDeliveryFee(1000, "0.02")).toBe("20.00");
    expect(calculateDeliveryFee(1500, "0.005")).toBe("7.50");
    expect(calculateDeliveryFee(333, "0.01")).toBe("3.33");
    expect(calculateDeliveryFee(1, "0.005")).toBe("0.01"); // half-up rounding
    expect(calculateDeliveryFee(0, "1.5")).toBe("0.00");
  });

  it("calculates free_return refund deducting reseller commission", () => {
    const res = calculateRefundBreakdown({
      orderAmount: "100.00",
      policyType: "free_return",
      resellerCommissionAmount: "10.00",
    });
    expect(res).toEqual({
      allowed: true,
      orderAmount: "100.00",
      penaltyAmount: "0.00",
      resellerCommissionDeducted: "10.00",
      refundAmount: "90.00",
    });
  });

  it("disallows refunds for no_return policy", () => {
    const res = calculateRefundBreakdown({
      orderAmount: "100.00",
      policyType: "no_return",
      resellerCommissionAmount: "10.00",
    });
    expect(res.allowed).toBe(false);
    expect(res.refundAmount).toBe("0.00");
  });

  it("calculates penalty_return refund (fixed & percent) clamping at 0.00", () => {
    const fixed = calculateRefundBreakdown({
      orderAmount: "200.00",
      policyType: "penalty_return",
      penaltyAmount: "25.00",
      resellerCommissionAmount: "15.00",
    });
    expect(fixed.refundAmount).toBe("160.00");

    const pct = calculateRefundBreakdown({
      orderAmount: "200.00",
      policyType: "penalty_return",
      penaltyPercent: "10",
      resellerCommissionAmount: "20.00",
    });
    expect(pct.penaltyAmount).toBe("20.00");
    expect(pct.refundAmount).toBe("160.00");

    const clamped = calculateRefundBreakdown({
      orderAmount: "50.00",
      policyType: "penalty_return",
      penaltyAmount: "45.00",
      resellerCommissionAmount: "20.00",
    });
    expect(clamped.penaltyAmount).toBe("45.00");
    expect(clamped.resellerCommissionDeducted).toBe("5.00");
    expect(clamped.refundAmount).toBe("0.00");
  });

  it("computes reseller commission accurately", () => {
    expect(calculateCommissionAmount("250.00", "10")).toBe("25.00");
    expect(calculateCommissionAmount("99.99", "12.5")).toBe("12.50");
    expect(calculateCommissionAmount("100.00", "0")).toBe("0.00");
  });
});
