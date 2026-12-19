import type { CostInputs } from "@/core/calc";
import type { Assumption } from "@/core/scenarios";
import type { Product, User } from "@/db/repo";
import { category, logisticsFee, payoutFees, taxRate } from "@/tariffs";

/** Raqam qayerdan olingan. Ekranda har qiymat yonida ko'rsatiladi. */
export type Origin =
  | "sales" // Uzumdagi haqiqiy sotuvlardan
  | "uzum" // Uzum kabinetidagi tovar ma'lumotidan
  | "table" // rasmiy tarif jadvalidan
  | "you" // egasi kiritgan
  | "assumed"; // taxmin

export type InputField = "cost" | "commission" | "logistics" | "ads" | "tax" | "returns" | "payoutFee";
export type Missing = "cost" | "commission";

export interface Resolved {
  inputs: CostInputs | null;
  origins: Partial<Record<InputField, Origin>>;
  missing: Missing[];
  /** Tannarx, komissiya yoki yetkazish taxmin bo'lsa true. */
  approximate: boolean;
}

/** Hajm noma'lum bo'lganda olinadigan taxmin: 4 litr. */
export const ASSUMED_LITRES = 4;

/** Taxminlarning ehtimoliy oralig'i: "taxminlar o'zgarsa" qatori shundan chiqadi. */
export const ASSUMPTION_RANGES = {
  ads: { key: "ads", low: { ads: 0 }, high: { ads: 1_000 } },
  returns: { key: "returns", low: { returns: 0 }, high: { returns: 1_500 } },
} satisfies Record<string, Assumption>;

type Source = Pick<
  Product,
  "cost" | "uzum_cost" | "fact_commission" | "uzum_commission" | "category_id" | "fact_logistics" | "litres" | "fact_returns"
>;
type Prefs = Pick<User, "tax_regime" | "ads" | "returns" | "payout">;

export function resolveInputs(p: Source, u: Prefs): Resolved {
  const origins: Resolved["origins"] = {};
  const missing: Missing[] = [];

  let cost: number | null = null;
  if (p.cost !== null) [cost, origins.cost] = [p.cost, "you"];
  // Uzumdagi "xarid narxi" 0 bo'lsa, odatda shunchaki to'ldirilmagan.
  else if (p.uzum_cost) [cost, origins.cost] = [p.uzum_cost, "uzum"];
  else missing.push("cost");

  let commission: number | null = null;
  const table = p.category_id === null ? null : category(p.category_id);
  const tableRate = table ? (table.rates.fbo ?? table.rates.fbs ?? table.rates.dbs) : null;
  if (p.fact_commission !== null) [commission, origins.commission] = [p.fact_commission, "sales"];
  else if (p.uzum_commission !== null) [commission, origins.commission] = [p.uzum_commission, "uzum"];
  else if (tableRate !== null) [commission, origins.commission] = [tableRate, "table"];
  else missing.push("commission");

  let logistics: number;
  if (p.fact_logistics !== null) [logistics, origins.logistics] = [p.fact_logistics, "sales"];
  else if (p.litres !== null) [logistics, origins.logistics] = [logisticsFee(p.litres), "table"];
  else [logistics, origins.logistics] = [logisticsFee(ASSUMED_LITRES), "assumed"];

  let returns = u.returns;
  origins.returns = "assumed";
  if (p.fact_returns !== null) [returns, origins.returns] = [p.fact_returns, "sales"];
  origins.ads = "assumed";
  origins.tax = "table";
  origins.payoutFee = "table";

  if (cost === null || commission === null) return { inputs: null, origins, missing, approximate: true };
  return {
    inputs: {
      cost,
      commission,
      logistics,
      ads: u.ads,
      tax: taxRate(u.tax_regime),
      returns,
      // Uzum qaytgan tovar uchun yetkazish pulini qaytaradi. Qayta qadoqlash va yo'l uchun ehtiyotkor taxmin: yana bitta yetkazish puli.
      returnCost: logistics,
      unsellable: 0,
      payoutFee: payoutFees().find((f) => f.key === u.payout)!.fee,
      other: 0,
      capitalMonthly: 0,
      capitalDays: 0,
    },
    origins,
    missing,
    approximate: origins.logistics === "assumed",
  };
}
