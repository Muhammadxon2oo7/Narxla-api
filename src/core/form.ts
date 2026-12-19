import { logisticsFrom, type FeePack } from "@/tariffs/fees";
import type { PayoutKey, TaxRegime } from "@/tariffs";
import type { CostInputs } from "./calc";
import type { Bp, Som } from "./money";
import type { Assumption } from "./scenarios";

/** Odam kiritadigan narsa. Majburiysi ikkita: tovar (komissiya) va qanchaga olgani. */
export interface CalcForm {
  cost: Som;
  commission: Bp;
  /** null: hajmi aytilmagan, taxmin olinadi. */
  litres: number | null;
  tax: TaxRegime;
  ads: Bp;
  returns: Bp;
  payout: PayoutKey;
  other: Som;
}

export const FORM_DEFAULTS = { litres: null, tax: "yatt", ads: 500, returns: 500, payout: "biweekly", other: 0 } as const satisfies Partial<CalcForm>;
export const ASSUMED_LITRES = 4;

/** Taxminlarning ehtimoliy oralig'i: "taxminlar o'zgarsa" qatori shundan chiqadi. */
export const ASSUMPTION_RANGES = {
  ads: { key: "ads", low: { ads: 0 }, high: { ads: 1_000 } },
  returns: { key: "returns", low: { returns: 0 }, high: { returns: 1_500 } },
} satisfies Record<string, Assumption>;

export function formInputs(f: CalcForm, fees: FeePack): CostInputs {
  const logistics = logisticsFrom(fees.logistics, f.litres ?? ASSUMED_LITRES);
  return {
    cost: f.cost,
    commission: f.commission,
    logistics,
    ads: f.ads,
    tax: fees.tax[f.tax],
    returns: f.returns,
    returnCost: logistics,
    unsellable: 0,
    payoutFee: fees.payout.find((p) => p.key === f.payout)!.fee,
    other: f.other,
    capitalMonthly: 0,
    capitalDays: 0,
  };
}

/** Foydalanuvchi tegmagan qiymatlar taxmin hisoblanadi va oraliq bilan ko'rsatiladi. */
export function formAssumptions(f: CalcForm, fees: FeePack, touched: ReadonlySet<string>): Assumption[] {
  const out: Assumption[] = [];
  if (!touched.has("ads")) out.push(ASSUMPTION_RANGES.ads);
  if (!touched.has("returns")) out.push(ASSUMPTION_RANGES.returns);
  if (f.litres === null) {
    out.push({
      key: "logistics",
      low: { logistics: logisticsFrom(fees.logistics, 1), returnCost: logisticsFrom(fees.logistics, 1) },
      high: { logistics: logisticsFrom(fees.logistics, 12), returnCost: logisticsFrom(fees.logistics, 12) },
    });
  }
  return out;
}
