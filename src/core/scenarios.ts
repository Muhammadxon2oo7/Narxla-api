import { breakdown, exactProfit, floorPrice, priceForMargin, type Breakdown, type CostInputs } from "./calc";
import { assertBp, BP, floorToStep, Frac, type Bp, type Som } from "./money";

export type Verdict = "ok" | "attention" | "loss";

/** Foyda shu ulushdan past bo'lsa, "e'tibor bering". */
export const THIN_MARGIN: Bp = 500;
export const DEFAULT_MARGIN: Bp = 2_000;

export function verdictOf(b: Pick<Breakdown, "profit" | "margin">, thin: Bp = THIN_MARGIN): Verdict {
  if (b.profit < 0) return "loss";
  return b.margin < thin ? "attention" : "ok";
}

export interface Compared {
  before: Breakdown;
  after: Breakdown;
  verdict: Verdict;
  /**
   * Avvalgi umumiy foydani olish uchun necha barobar ko'p sotish kerak, o'ndan birlarda (15 = 1,5 barobar).
   * null: yangi narxda foyda yo'q yoki avval ham foyda bo'lmagan.
   */
  salesTimes10: number | null;
}

/** Ikki narxni solishtiradi: chegirma ham, aksiya ham shu hisobga keladi. */
export function comparePrices(i: CostInputs, from: Som, to: Som): Compared {
  const before = breakdown(i, from);
  const after = breakdown(i, to);
  const was = exactProfit(i, from);
  const now = exactProfit(i, to);
  const salesTimes10 = was.sign > 0 && now.sign > 0 ? was.div(now).mul(Frac.of(10)).ceil() : null;
  return { before, after, verdict: verdictOf(after), salesTimes10 };
}

export function discountedPrice(price: Som, discount: Bp): Som {
  assertBp("discount", discount);
  return floorToStep(Frac.of(price).mul(Frac.of(BP - discount, BP)));
}

/** Zararsiz qilish mumkin bo'lgan eng katta chegirma, butun foizda. null: hozirgi narxning o'zi zararli. */
export function maxDiscount(i: CostInputs, price: Som): Bp | null {
  const floor = floorPrice(i);
  if (!floor.ok || price < floor.price) return null;
  let percent = Math.floor(((price - floor.price) * 100) / price);
  // Chegirmali narx ham qadamga yaxlitlanadi, shuning uchun natijani aynan shu yo'l bilan tekshiramiz.
  while (percent > 0 && discountedPrice(price, percent * 100) < floor.price) percent--;
  return percent * 100;
}

export interface Assumption {
  key: "ads" | "returns" | "logistics" | "tax";
  low: Partial<CostInputs>;
  high: Partial<CostInputs>;
}

/** Taxminlar o'zgarsa, eng past narx qaysi oraliqda yurishini ko'rsatadi. */
export function floorRange(i: CostInputs, assumptions: Assumption[]): { low: Som; high: Som } | null {
  const pick = (side: "low" | "high") =>
    floorPrice(assumptions.reduce<CostInputs>((acc, a) => ({ ...acc, ...a[side] }), i));
  const low = pick("low");
  const high = pick("high");
  return low.ok && high.ok ? { low: low.price, high: high.price } : null;
}

/** Tavsiya narx foyda ulushi bilan; foizlar yig'indisi ruxsat bermasa, pastroq ulush taklif qilinadi. */
export function suggest(i: CostInputs, margin: Bp = DEFAULT_MARGIN): { price: Som; margin: Bp; reduced: boolean } | null {
  for (let m = margin; m > 0; m -= 500) {
    const r = priceForMargin(i, m);
    if (r.ok) return { price: r.price, margin: m, reduced: m !== margin };
  }
  return null;
}
