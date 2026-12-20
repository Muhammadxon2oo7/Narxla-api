import type { CostInputs } from "@/core/calc";
import { ASSUMED_LITRES, FORM_DEFAULTS } from "@/core/form";
import { BP, type Bp, type Som } from "@/core/money";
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
  | "own_commission" | "own_logistics" | "shop_commission" | "shop_delivery" | "price"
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

/**
 * Kabinetdagi "xarid narxi" ko'pincha tovar ochilayotganda shunchaki yozib qo'yilgan son: 99 000 ga sotiladigan sumkada ham 99 000.
 * U bilan har sotuv zarar chiqsa yoki narxning yigirmadan biriga ham yetmasa, hisobga olinmaydi: to'g'rimi, egasidan so'raladi.
 */
export function doubtfulCost(p: Source): Som | null {
  if (p.cost !== null || !p.uzum_cost) return null;
  const fee = Math.round((p.price * (commissionOf(p)?.[0] ?? 0)) / BP);
  // O'lchami yozilmagan tovarda eng yuqori haq ketadi, bu esa tannarxning aybi emas.
  const way = sizeMissing(p) ? logisticsFee(ASSUMED_LITRES) : logisticsOf(p)[0];
  return p.uzum_cost + fee + way >= p.price || p.uzum_cost * 20 < p.price ? p.uzum_cost : null;
}
/** Ishonsa bo'ladigan tannarx: egasi yozgani, bo'lmasa kabinetdagi shubhasiz son. */
export const knownCost = (p: Source): Som | null => p.cost ?? (doubtfulCost(p) === null ? p.uzum_cost || null : null);

export function resolveInputs(p: Source, u: Prefs): Resolved {
  const origins: Resolved["origins"] = {};
  const missing: Missing[] = [];

  let cost: number | null = null;
  if (p.cost !== null) [cost, origins.cost] = [p.cost, "you"];
  // Uzumdagi "xarid narxi" 0 bo'lsa, odatda shunchaki to'ldirilmagan.
  else if (knownCost(p) !== null) [cost, origins.cost] = [knownCost(p), "uzum"];
  else missing.push("cost");

  let commission: number | null = null;
  const rate = commissionOf(p);
  if (rate) [commission, origins.commission] = rate;
  else missing.push("commission");

  const [logistics, from] = logisticsOf(p);
  origins.logistics = from;

  let returns = u.returns;
  // Sozlamada odatdagidan boshqa son turgan bo'lsa, uni egasi yozgan.
  origins.returns = u.returns === FORM_DEFAULTS.returns ? "assumed" : "you";
  if (p.fact_returns !== null) [returns, origins.returns] = [p.fact_returns, "sales"];
  origins.ads = u.ads === FORM_DEFAULTS.ads ? "assumed" : "you";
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
