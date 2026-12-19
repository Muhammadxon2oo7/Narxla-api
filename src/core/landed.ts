import customs from "../../data/tariffs/customs-2026-09-01.json";
import { BP, MAX_SOM, type Bp, type Som } from "./money";

/** Chetdan olib kelingan tovar bittasi qanchaga tushishi. Stavkalar bojxona hujjatlaridan, sanasi bilan. */
export const CUSTOMS = { source: customs.source, feeSource: customs.feeSource, effectiveFrom: customs.effectiveFrom, checkedOn: customs.checkedOn };
export const DUTIES = customs.duties.map((d) => ({ id: d.id, code: d.code, rate: d.rate as Bp, min: d.min as { usd: number; per: "kg" | "piece" } | null }));
export type Duty = (typeof DUTIES)[number];

export interface Batch {
  /** 1 birlik valyuta necha so'm. */
  rate: number;
  usd: number;
  /** Bittasining narxi va butun partiyaning yo'l puli, shu valyutada. */
  price: number;
  freight: number;
  count: number;
  kg: number;
  duty: Duty;
  /** Kelib chiqish hujjati bormi. Bo'lmasa, boj ikki barobar. */
  proof: boolean;
  /** Chegaradan omborgacha yetkazish, so'm. */
  local: Som;
}
export const LANDED_KEYS = ["goods", "freight", "duty", "vat", "fee", "local"] as const;
export interface Landed { parts: Record<(typeof LANDED_KEYS)[number], Som>; total: Som; each: Som }

/** null: son chegaradan tashqarida yoki og'irlik kerak, lekin yozilmagan. */
export function landed(b: Batch): Landed | null {
  const numbers = [b.rate, b.usd, b.price, b.count];
  if (numbers.some((n) => !(n > 0) || !Number.isFinite(n)) || b.freight < 0 || b.kg < 0 || b.local < 0 || !Number.isSafeInteger(b.count)) return null;
  if (b.duty.min?.per === "kg" && b.kg === 0) return null;
  const goods = Math.round(b.price * b.count * b.rate);
  const freight = Math.round(b.freight * b.rate);
  const value = goods + freight;
  const least = b.duty.min ? b.duty.min.usd * b.usd * (b.duty.min.per === "kg" ? b.kg : b.count) : 0;
  const duty = Math.round(Math.max((value * b.duty.rate) / BP, least) * (b.proof ? 1 : 2));
  const vat = Math.round(((value + duty) * customs.vat) / BP);
  const step = customs.fee.find((f) => f.toUsd === null || value / b.usd <= f.toUsd)!;
  const parts = { goods, freight, duty, vat, fee: Math.round((customs.unit * step.units10) / 10), local: Math.round(b.local) };
  const total = LANDED_KEYS.reduce((s, k) => s + parts[k], 0);
  const each = Math.ceil(total / b.count);
  return each > MAX_SOM || !Number.isSafeInteger(total) ? null : { parts, total, each };
}
