import type { CalcForm } from "./form";
import { MAX_SOM } from "./money";

/**
 * Hisobni havolaga sig'diradi: hamma taxmin ham ichida, shuning uchun ochgan odam aynan shu raqamlarni ko'radi.
 * Telegram start yuklamasi 64 belgigacha, faqat harf, raqam va chiziqcha.
 */
export interface Shared {
  cat: number;
  price: number;
  margin: number;
  form: Pick<CalcForm, "cost" | "litres" | "tax" | "ads" | "returns" | "payout" | "other" | "delivery">;
}
const TAX = ["yatt", "self", "company", "unknown"] as const;
const PAYOUT = ["biweekly", "weekly", "daily", "urgent"] as const;
const LIMITS = [99_999_999, MAX_SOM, MAX_SOM, 10_000, 3, 5_000, 5_000, 3, MAX_SOM, MAX_SOM, 6_000];

export function encodeShare({ cat, price, margin, form: f }: Shared): string | null {
  const n = [cat, f.cost, price, f.litres ?? 0, TAX.indexOf(f.tax), f.ads, f.returns, PAYOUT.indexOf(f.payout), f.other, f.delivery ?? 0, margin];
  if (n.some((v, i) => !Number.isSafeInteger(v) || v < 0 || v > LIMITS[i]!) || cat === 0 || f.cost === 0 || price === 0) return null;
  const code = `h-${n.map((v) => v.toString(36)).join("-")}`;
  return code.length <= 64 ? code : null;
}
export function decodeShare(code: unknown): Shared | null {
  if (typeof code !== "string" || code.length > 64 || !/^h(-[0-9a-z]{1,8}){11}$/.test(code)) return null;
  const n = code.split("-").slice(1).map((v) => parseInt(v, 36));
  if (n.some((v, i) => v > LIMITS[i]!)) return null;
  const [cat, cost, price, litres, tax, ads, returns, payout, other, delivery, margin] = n as [number, number, number, number, number, number, number, number, number, number, number];
  if (!cat || !cost || !price || margin < 100) return null;
  return { cat, price, margin, form: { cost, litres: litres || null, tax: TAX[tax]!, ads, returns, payout: PAYOUT[payout]!, other, delivery: delivery || null } };
}
