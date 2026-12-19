import type { Som } from "./money";

/** Bitta kun uchun kuzatilgan eng past narx. `day`: YYYY-MM-DD (Toshkent vaqti). */
export interface DayPrice {
  day: string;
  low: Som;
}

export const WINDOW_DAYS = 30;

export type OldPriceCheck =
  | { status: "not_shown"; lowest: Som | null; daysSeen: number }
  | { status: "no_history"; lowest: null; daysSeen: 0 }
  | { status: "start_unknown"; lowest: Som | null; daysSeen: number }
  | { status: "too_high" | "fits" | "fits_so_far"; lowest: Som; lowestDay: string; daysSeen: number };

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Chizilgan "eski narx"ni chegirma boshlanishidan oldingi 30 kundagi eng past narx bilan solishtiradi.
 *
 * Bir kun yetishmasa ham "mos" demaymiz: ko'rilmagan kunda narx pastroq bo'lgan bo'lishi mumkin.
 * Aksincha, "baland" degan xulosa uchun bitta past kun ham yetarli.
 */
export function checkOldPrice(
  history: DayPrice[],
  price: Som,
  oldPrice: Som | null,
  discountStart: string | null,
): OldPriceCheck {
  if (discountStart === null) {
    const lowest = history.length > 0 ? Math.min(...history.map((h) => h.low)) : null;
    const daysSeen = new Set(history.map((h) => h.day)).size;
    if (oldPrice === null || oldPrice <= price) return { status: "not_shown", lowest, daysSeen };
    return daysSeen === 0
      ? { status: "no_history", lowest: null, daysSeen: 0 }
      : { status: "start_unknown", lowest, daysSeen };
  }
  const from = addDays(discountStart, -WINDOW_DAYS);
  const inWindow = history.filter((h) => h.day >= from && h.day < discountStart);
  const daysSeen = new Set(inWindow.map((h) => h.day)).size;
  const lowest = inWindow.reduce<DayPrice | null>((m, h) => (m === null || h.low < m.low ? h : m), null);

  if (oldPrice === null || oldPrice <= price) return { status: "not_shown", lowest: lowest?.low ?? null, daysSeen };
  if (lowest === null) return { status: "no_history", lowest: null, daysSeen: 0 };
  const base = { lowest: lowest.low, lowestDay: lowest.day, daysSeen };
  if (oldPrice > lowest.low) return { status: "too_high", ...base };
  return { status: daysSeen >= WINDOW_DAYS ? "fits" : "fits_so_far", ...base };
}

/**
 * Chegirma boshlangan kun: hozirgi narxdan oldin qimmatroq narx ko'rilgan bo'lsa, shundan keyingi birinchi kun.
 * Bunday kun ko'rilmagan bo'lsa null: chegirma biz kuzatishni boshlashdan oldin boshlangan bo'lishi mumkin.
 */
export function guessDiscountStart(history: DayPrice[], price: Som): string | null {
  const days = [...history].sort((a, b) => (a.day < b.day ? 1 : -1));
  let start: string | null = null;
  for (const d of days) {
    if (d.low > price) return start;
    if (d.low < price) return null;
    start = d.day;
  }
  return null;
}
