import type { Bp, Som } from "@/core/money";
import type { PayoutKey, SourceNote, TaxRegime } from "./index";

/** Brauzerga katta toifa jadvali emas, faqat shu kichik to'plam yuboriladi. */
export interface FeePack {
  logistics: { firstLitre: Som; nextLitre: Som; max: Som; noDimensions: Som };
  payout: { key: PayoutKey; fee: Bp }[];
  tax: Record<TaxRegime, Bp>;
  sources: { commission: SourceNote; fees: SourceNote; tax: SourceNote };
}

export function logisticsFrom(rule: FeePack["logistics"], litres: number | null): Som {
  if (litres === null) return rule.noDimensions;
  if (!Number.isFinite(litres) || litres <= 0) throw new RangeError("litres");
  return Math.min(rule.max, rule.firstLitre + (Math.max(1, Math.ceil(litres)) - 1) * rule.nextLitre);
}
/** O'lcham (sm) -> litr, yuqoriga. */
export const litresOf = (l: number, w: number, h: number): number => Math.max(1, Math.ceil((l * w * h) / 1000));
