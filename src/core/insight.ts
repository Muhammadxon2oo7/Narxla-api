import { breakdown, type CostInputs } from "./calc";
import type { Som } from "./money";

/** Bir tovarning bir kuni. `sold` null: o'sha kun sotuvi o'qilmagan. */
export interface Day {
  day: string;
  /** Kun davomida o'zgarmagan narx; o'zgargan yoki noma'lum bo'lsa null. */
  price: Som | null;
  sold: number | null;
  /** false: omborda qolmagan edi, sotuv shuning uchun ham yo'q. */
  inStock: boolean;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** Shu kunda qolgan pul. Sotuv bor-u narx noma'lum bo'lsa null. */
export const kept = (inputs: CostInputs, d: Pick<Day, "price" | "sold">): Som | null =>
  d.sold === null ? null : d.sold === 0 ? 0 : d.price === null ? null : breakdown(inputs, d.price).profit * d.sold;

export interface Level {
  price: Som;
  days: number;
  sold: number;
  /** Kuniga o'rtacha qolgan pul. */
  perDay: Som;
}
export const LEVEL_DAYS = 7;
export const LEVEL_SOLD = 20;
/** Shundan kam sotuvdan xulosa chiqmaydi: farq tasodif bo'lishi mumkin. */
const ENOUGH_SOLD = 10;
/** Kunlik foyda farqi shundan kichik bo'lsa, bir narxni "yaxshiroq" deyishga asos yo'q. */
const SAME = 0.05;
export type BestPrice =
  /** Solishtirish uchun ma'lumot yetarli emas. */
  | { kind: "few"; levels: Level[] }
  /** `same`: hozirgi narx bilan eng yaxshi boshqa narx orasida sezilarli farq yo'q. */
  | { kind: "best"; levels: Level[]; best: Level; current: Level | null; same: boolean };

/**
 * Qaysi narxda kuniga ko'proq pul qolgan. Faqat do'konda haqiqatan turgan narxlar solishtiriladi:
 * sinab ko'rilmagan narx uchun sotuv soni o'ylab topilmaydi.
 */
export function bestPrice(inputs: CostInputs, days: Day[], price: Som): BestPrice {
  const groups = new Map<Som, number[]>();
  for (const d of days) if (d.price !== null && d.sold !== null && (d.inStock || d.sold > 0)) groups.set(d.price, [...(groups.get(d.price) ?? []), d.sold]);
  const levels = [...groups]
    .filter(([, sold]) => sold.length >= LEVEL_DAYS)
    .map(([p, sold]): Level => ({ price: p, days: sold.length, sold: sum(sold), perDay: Math.round((breakdown(inputs, p).profit * sum(sold)) / sold.length) }))
    .sort((a, b) => b.perDay - a.perDay || b.price - a.price);
  if (levels.length < 2 || sum(levels.map((l) => l.sold)) < LEVEL_SOLD) return { kind: "few", levels };
  const best = levels[0]!;
  // Eng yaxshi narxning o'zida kam sotilgan bo'lsa, u tasodif bo'lishi mumkin.
  if (best.sold < ENOUGH_SOLD) return { kind: "few", levels };
  const current = levels.find((l) => l.price === price) ?? null;
  const other = levels.find((l) => l !== current)!;
  return { kind: "best", levels, best, current, same: current !== null && Math.abs(other.perDay - current.perDay) < Math.abs(best.perDay) * SAME };
}

export interface Effect {
  daysBefore: number;
  daysAfter: number;
  /** Kuniga o'rtacha sotuv, o'ndan birlarda (25 = 2,5 ta). */
  before10: number;
  after10: number;
  perDayBefore: Som;
  perDayAfter: Som;
}
const WINDOW = 7;
const ENOUGH = 3;
/**
 * Narx o'zgargandan keyin nima bo'ldi: o'zgarish kunining o'zi hisobga kirmaydi,
 * ikki tomonda kamida 3 ta o'qilgan kun va jami 10 ta sotuv kerak. Bu kuzatuv, sabab isboti emas.
 */
export function effectOf(inputs: CostInputs, days: Day[], change: { day: string; was: Som; price: Som }): Effect | null {
  const usable = (d: Day, price: Som) => d.sold !== null && d.price === price && (d.inStock || d.sold > 0);
  const before = days.filter((d) => d.day < change.day && usable(d, change.was)).slice(-WINDOW);
  const after = days.filter((d) => d.day > change.day && usable(d, change.price)).slice(0, WINDOW);
  if (before.length < ENOUGH || after.length < ENOUGH) return null;
  if (sum([...before, ...after].map((d) => d.sold!)) < ENOUGH_SOLD) return null;
  const rate = (list: Day[]) => sum(list.map((d) => d.sold!)) / list.length;
  const [b, a] = [rate(before), rate(after)];
  return {
    daysBefore: before.length,
    daysAfter: after.length,
    before10: Math.round(b * 10),
    after10: Math.round(a * 10),
    perDayBefore: Math.round(breakdown(inputs, change.was).profit * b),
    perDayAfter: Math.round(breakdown(inputs, change.price).profit * a),
  };
}
