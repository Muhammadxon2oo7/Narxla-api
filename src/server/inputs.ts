import type { CostInputs } from "@/core/calc";
import { ASSUMED_LITRES } from "@/core/form";
import type { Bp, Som } from "@/core/money";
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

type Source = Pick<
  Product,
  | "marketplace" | "cost" | "uzum_cost" | "fact_commission" | "uzum_commission" | "category_id" | "uzum_litres" | "fact_logistics" | "litres" | "fact_returns"
  | "own_commission" | "own_logistics" | "shop_commission" | "shop_delivery"
>;
type Prefs = Pick<User, "tax_regime" | "ads" | "returns" | "payout">;

/** Tarifini bilganimiz faqat Uzum. Boshqa marketda komissiya va yetkazishni egasi aytadi, biz o'ylab topmaymiz. */
const listed = (p: Source) => p.marketplace === "uzum";

function commissionOf(p: Source): [Bp, Origin] | null {
  // Kalitli Uzum do'konida bu ikkisi doim bo'sh, shuning uchun haqiqiy ma'lumotni to'sib qo'ymaydi.
  const own = p.own_commission ?? p.shop_commission;
  if (own !== null) return [own, "you"];
  if (!listed(p)) return null;
  if (p.fact_commission !== null) return [p.fact_commission, "sales"];
  if (p.uzum_commission !== null) return [p.uzum_commission, "uzum"];
  const rates = p.category_id === null ? null : category(p.category_id)?.rates;
  const rate = rates ? (rates.fbo ?? rates.fbs ?? rates.dbs) : null;
  return rate === null ? null : [rate, "table"];
}

function logisticsOf(p: Source): [Som, Origin] {
  const own = p.own_logistics ?? p.shop_delivery;
  if (own !== null) return [own, "you"];
  if (!listed(p)) return [0, "assumed"];
  // Uzum haqni kabinetdagi o'lchamdan oladi, shuning uchun u eski sotuvlardagi haqdan ham yangiroq.
  if (p.uzum_litres !== null) return [logisticsFee(p.uzum_litres || null), "uzum"];
  if (p.fact_logistics !== null) return [p.fact_logistics, "sales"];
  if (p.litres !== null) return [logisticsFee(p.litres), "table"];
  return [logisticsFee(ASSUMED_LITRES), "assumed"];
}

/** Uzum kabinetida o'lcham yo'q: har sotuvdan eng yuqori yetkazish haqi ketadi. */
export const sizeMissing = (p: Pick<Product, "marketplace" | "uzum_litres">) => p.marketplace === "uzum" && p.uzum_litres === 0;

export function resolveInputs(p: Source, u: Prefs): Resolved {
  const origins: Resolved["origins"] = {};
  const missing: Missing[] = [];

  let cost: number | null = null;
  if (p.cost !== null) [cost, origins.cost] = [p.cost, "you"];
  // Uzumdagi "xarid narxi" 0 bo'lsa, odatda shunchaki to'ldirilmagan.
  else if (p.uzum_cost) [cost, origins.cost] = [p.uzum_cost, "uzum"];
  else missing.push("cost");

  let commission: number | null = null;
  const rate = commissionOf(p);
  if (rate) [commission, origins.commission] = rate;
  else missing.push("commission");

  const [logistics, from] = logisticsOf(p);
  origins.logistics = from;

  let returns = u.returns;
  origins.returns = "assumed";
  if (p.fact_returns !== null) [returns, origins.returns] = [p.fact_returns, "sales"];
  origins.ads = "assumed";
  origins.tax = "table";
  origins.payoutFee = listed(p) ? "table" : "you";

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
      payoutFee: listed(p) ? payoutFees().find((f) => f.key === u.payout)!.fee : 0,
      other: 0,
      capitalMonthly: 0,
      capitalDays: 0,
    },
    origins,
    missing,
    approximate: origins.logistics === "assumed",
  };
}
