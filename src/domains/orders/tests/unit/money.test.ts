import { describe, expect, it } from "@jest/globals";
import {
  centsToDecimal,
  decimalToCents,
  resolveEffectiveUnitPrice,
} from "../../utils/money";

describe("orders money and wholesale tier math", () => {
  it("converts decimals to integer cents without float drift", () => {
    expect(decimalToCents("0")).toBe(0n);
    expect(decimalToCents("10.5")).toBe(1050n);
    expect(decimalToCents("19.99")).toBe(1999n);
    expect(centsToDecimal(decimalToCents("0.10") + decimalToCents("0.20"))).toBe("0.30");
    expect(centsToDecimal(decimalToCents("450.50") * 3n)).toBe("1351.50");
  });

  it("picks the highest applicable wholesale tier", () => {
    const tiers = [
      { minQuantity: 5, unitPrice: "420.00" },
      { minQuantity: 20, unitPrice: "380.00" },
    ];
    expect(resolveEffectiveUnitPrice("450.00", tiers, 4)).toMatchObject({
      unitPrice: "450.00",
      appliedTierMinQuantity: null,
    });
    expect(resolveEffectiveUnitPrice("450.00", tiers, 5)).toMatchObject({
      unitPrice: "420.00",
      appliedTierMinQuantity: 5,
    });
    expect(resolveEffectiveUnitPrice("450.00", tiers, 25)).toMatchObject({
      unitPrice: "380.00",
      appliedTierMinQuantity: 20,
    });
  });

  it("rejects malformed decimal strings", () => {
    expect(() => decimalToCents("-10.00")).toThrow();
    expect(() => decimalToCents("10.999")).toThrow();
    expect(() => decimalToCents("abc")).toThrow();
  });
});
