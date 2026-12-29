/**
 * Exact integer-cent arithmetic to prevent floating-point drift in order totals.
 */
export function decimalToCents(raw: string): bigint {
  const trimmed = raw.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid decimal monetary value: "${raw}"`);
  }
  const whole = BigInt(match[1]);
  const fracStr = (match[2] ?? "").padEnd(2, "0");
  const frac = BigInt(fracStr);
  return whole * 100n + frac;
}

export function centsToDecimal(cents: bigint): string {
  const sign = cents < 0n ? "-" : "";
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${sign}${whole.toString()}.${frac}`;
}

export interface WholesaleTierPrice {
  minQuantity: number;
  unitPrice: string;
}

export interface EffectiveUnitPrice {
  unitPrice: string;
  unitPriceCents: bigint;
  appliedTierMinQuantity: number | null;
}

/**
 * Selects the highest applicable wholesale tier where `quantity >= minQuantity`.
 */
export function resolveEffectiveUnitPrice(
  baseUnitPrice: string,
  tiers: WholesaleTierPrice[],
  quantity: number,
): EffectiveUnitPrice {
  let chosen: WholesaleTierPrice | null = null;
  for (const tier of tiers) {
    if (quantity >= tier.minQuantity) {
      if (!chosen || tier.minQuantity > chosen.minQuantity) {
        chosen = tier;
      }
    }
  }

  const unitPrice = chosen ? chosen.unitPrice : baseUnitPrice;
  return {
    unitPrice,
    unitPriceCents: decimalToCents(unitPrice),
    appliedTierMinQuantity: chosen ? chosen.minQuantity : null,
  };
}
