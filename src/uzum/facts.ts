import { BP, MAX_SOM, type Bp, type Som } from "@/core/money";
import type { UzumSku, UzumSoldSku } from "./schema";

export interface SaleFacts {
  sold: number;
  returned: number;
  /** Bitta donaning sotuv narxi; qatorda har xil narx aralashgan bo'lsa null. */
  price: Som | null;
  /** Haqiqiy komissiya ulushi; aniq hisoblab bo'lmasa null. */
  commission: Bp | null;
  /** Bitta tovarga haqiqiy yetkazish puli. */
  logistics: Som | null;
  /** Sotuvchi kabinetda yozgan xarid narxi, bittasiga. */
  cost: Som | null;
}

/**
 * Sotuv hisobotidan haqiqiy komissiya, yetkazish puli va xarid narxini chiqaradi.
 *
 * Summalar qatordagi hamma donaga tegishli: haqiqiy do'konda 2 ta sotilgan qatorda narx ham, komissiya ham,
 * yetkazish ham ikki baravar turadi. "sellerProfit" ishlatilmaydi: unda yetkazish ayrilmagan va boshqa buyurtma summasi aralashadi.
 * Soni 0 bo'lgan qatorlar keladi, ulardan faqat "sotuv yo'q" degan xulosa chiqadi.
 */
export function saleFacts(s: UzumSoldSku): SaleFacts {
  const amount = s.amount ?? 0;
  const returned = s.amountReturns ?? 0;
  const out: SaleFacts = { sold: Math.max(0, amount - returned), returned, price: null, commission: null, logistics: null, cost: null };
  if (amount <= 0) return out;
  if (s.purchasePrice) out.cost = Math.round(s.purchasePrice / amount);
  if (!s.sellPrice) return out;
  if (s.sellPrice % amount === 0) out.price = s.sellPrice / amount;
  const rate = s.commission === null ? -1 : Math.round((s.commission * BP) / s.sellPrice);
  if (rate >= 0 && rate <= 5_000) out.commission = rate;
  if (s.logisticDeliveryFee !== null && s.logisticDeliveryFee >= 0) out.logistics = Math.round(s.logisticDeliveryFee / amount);
  return out;
}

/** "commission" maydoni foizda keladi: haqiqiy sotuvlardagi ushlanma bilan solishtirib tekshirilgan. Foizga o'xshamasa ishlatilmaydi. */
export function percentToBp(value: number | null): Bp | null {
  if (value === null || !Number.isFinite(value) || value < 0.5 || value > 50) return null;
  return Math.round(value * 100);
}

/** Qadoq hajmi, litr. 0: kabinetda o'lcham yozilmagan. null: Uzum bu maydonni bermagan. */
export function litresIn(d: UzumSku["skuDimension"]): number | null {
  if (!d) return null;
  const mm3 = (d.length ?? 0) * (d.width ?? 0) * (d.height ?? 0);
  return mm3 > 0 ? Math.max(1, Math.ceil(mm3 / 1_000_000)) : 0;
}

export interface PromoOffer {
  /** Uzum taklif qilgan narx; qatnashayotgan tovarda kelmaydi. */
  price: Som | null;
  name: string | null;
  until: string;
  joined: boolean;
}
/** Hozir amaldagi aksiya taklifi. Uzum tugagan aksiyalarni ham qaytaraveradi, ular tashlanadi. */
export function promoOf(s: Pick<UzumSku, "specialOffer">, now: Date): PromoOffer | null {
  const o = s.specialOffer;
  if (!o?.endDate || o.endDate <= now.getTime() || o.endDate > 8e15) return null;
  const price = o.mechanicPrice && o.mechanicPrice > 0 && o.mechanicPrice <= MAX_SOM ? o.mechanicPrice : null;
  const joined = o.inOffer === true;
  return joined || price ? { price, name: o.promoName?.slice(0, 120) ?? null, until: new Date(o.endDate).toISOString(), joined } : null;
}

/** Uzum reytingi o'ndan bir aniqlikda: "4.8" 48 bo'ladi. Baholanmagan bo'lsa null. */
export function starsOf(value: string | number | null | undefined): number | null {
  const n = Math.round(Number(String(value ?? "").replace(",", ".")) * 10);
  return n >= 10 && n <= 50 ? n : null;
}
