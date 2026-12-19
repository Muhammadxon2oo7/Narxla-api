import { BP, type Bp, type Som } from "@/core/money";
import type { UzumSoldSku } from "./schema";

export interface SaleFacts {
  sold: number;
  returned: number;
  /** Bitta donaning sotuv narxi; aniq bo'lmasa null. */
  price: Som | null;
  /** Haqiqiy komissiya ulushi; aniq hisoblab bo'lmasa null. */
  commission: Bp | null;
  /** Bitta tovarga haqiqiy yetkazish puli. */
  logistics: Som | null;
}

/**
 * Sotuv hisobotidan haqiqiy komissiya va yetkazish pulini chiqaradi.
 *
 * Rasmiy hujjat bu summalar bitta donaga yoki jamiga tegishli ekanini aytmaydi. Taxmin qilmaymiz:
 * "tushum − komissiya − yetkazish = sotuvchiga" tengligi qaysi holda to'g'ri chiqsa, o'shani olamiz.
 * Hech qaysisi to'g'ri chiqmasa, null qaytadi va tizim rasmiy jadvaldagi stavkada qoladi.
 */
export function saleFacts(s: UzumSoldSku): SaleFacts {
  const amount = s.amount ?? 0;
  const returned = s.amountReturns ?? 0;
  const { sellPrice, commission, logisticDeliveryFee: logistics, sellerProfit } = s;
  const base = { sold: Math.max(0, amount - returned), returned, price: amount === 1 && sellPrice ? sellPrice : null, commission: null, logistics: null };
  if (!sellPrice || commission === null || logistics === null || sellerProfit === null || amount <= 0) return base;

  const closes = (revenue: number) => Math.abs(revenue - commission - logistics - sellerProfit) <= Math.max(amount, revenue / 1_000);
  const units = closes(sellPrice * amount) ? amount : closes(sellPrice) ? 1 : base.sold > 0 && closes(sellPrice * base.sold) ? base.sold : null;
  if (units === null) return base;
  if (units === amount) base.price = sellPrice;
  const rate = Math.round((commission * BP) / (sellPrice * units));
  if (rate < 0 || rate > 5_000) return base;
  return { ...base, commission: rate, logistics: Math.round(logistics / units) };
}

/** Uzum "commission" maydoni foizda keladi deb hujjatda yozilmagan; foizga o'xshamasa ishlatilmaydi. */
export function percentToBp(value: number | null): Bp | null {
  if (value === null || !Number.isFinite(value) || value < 0.5 || value > 50) return null;
  return Math.round(value * 100);
}
