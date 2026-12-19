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
  /** Uzum omboriga olinmaydigan tovar: sotuvchi o'zi yetkazadi. */
  selfDelivery: boolean;
  /** Shunda bittasini yetkazishga ketadigan pul. null: aytilmagan. */
  delivery: Som | null;
}

export const FORM_DEFAULTS = { litres: null, tax: "yatt", ads: 500, returns: 500, payout: "biweekly", other: 0, delivery: null } as const satisfies Partial<CalcForm>;
export const ASSUMED_LITRES = 4;

/** Taxminlarning ehtimoliy oralig'i: "taxminlar o'zgarsa" qatori shundan chiqadi. */
export const ASSUMPTION_RANGES = {
  ads: { key: "ads", low: { ads: 0 }, high: { ads: 1_000 } },
  returns: { key: "returns", low: { returns: 0 }, high: { returns: 1_500 } },
} satisfies Record<string, Assumption>;

export function formInputs(f: CalcForm, fees: FeePack): CostInputs {
  // O'zi yetkazsa, Uzum yetkazish haqini ushlamaydi: sotuvchining o'z xarajati qo'shiladi.
  const own = f.delivery ?? 0;
  const logistics = f.selfDelivery ? 0 : logisticsFrom(fees.logistics, f.litres ?? ASSUMED_LITRES);
  return {
    cost: f.cost,
    commission: f.commission,
    logistics,
    ads: f.ads,
    tax: fees.tax[f.tax],
    returns: f.returns,
    returnCost: f.selfDelivery ? own : logistics,
    unsellable: 0,
    payoutFee: fees.payout.find((p) => p.key === f.payout)!.fee,
    other: f.other + (f.selfDelivery ? own : 0),
    capitalMonthly: 0,
    capitalDays: 0,
  };
}

/** Foydalanuvchi tegmagan qiymatlar taxmin hisoblanadi va oraliq bilan ko'rsatiladi. */
export function formAssumptions(f: CalcForm, fees: FeePack, touched: ReadonlySet<string>): Assumption[] {
  const out: Assumption[] = [];
  if (!touched.has("ads")) out.push(ASSUMPTION_RANGES.ads);
  if (!touched.has("returns")) out.push(ASSUMPTION_RANGES.returns);
  if (!touched.has("tax") && f.tax === "yatt") out.push({ key: "tax", low: {}, high: { tax: fees.tax.company } });
  if (f.litres === null && !f.selfDelivery) {
    out.push({
      key: "logistics",
      low: { logistics: logisticsFrom(fees.logistics, 1), returnCost: logisticsFrom(fees.logistics, 1) },
      high: { logistics: logisticsFrom(fees.logistics, 12), returnCost: logisticsFrom(fees.logistics, 12) },
    });
  }
  return out;
}
