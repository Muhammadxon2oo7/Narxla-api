/**
 * Ko'rsatkichlar lug'ati. Har ustun shu ro'yxatdagi bitta ko'rsatkich: nomi `me.<id>`, qanday hisoblangani `me.<id>.how`.
 * Bitta nom hamma jadvalda bitta narsani bildiradi.
 */
export type Unit = "som" | "bp" | "n" | "n10" | "days" | "times10" | "text" | "moment" | "least";
export const METRICS = {
  price: "som", cost: "som", profit: "som", margin: "bp", floor: "som", sold: "n", left30: "som",
  low: "som", mid: "som", high: "som", shops: "n", cheaper: "n", gap: "bp",
  was: "som", now: "som", change: "bp", when: "moment",
  promo: "som", promoProfit: "som", times: "times10", maxoff: "bp",
  old: "som", off: "bp", lowest: "som", daysSeen: "days", verdict: "text",
  maxcost: "som", room: "som",
  sum: "som", share: "bp",
  rate: "som", m1: "bp", m3: "bp", y1: "bp",
  perday: "n10", versus: "bp", sample: "days",
  fee: "bp", wait: "days", fee30: "som", monthly: "bp",
  leader: "text", orders: "least", week: "n", stars: "n10", leaderPrice: "som", soldAll: "n",
  place: "text", first: "text", ownOrders: "least", kinOrders: "least", kinPrice: "som", ownStars: "n10", kinStars: "n10", photos: "n", kinPhotos: "n",
  stock: "n", lasts: "days", tied: "som",
} as const satisfies Record<string, Unit>;
export type MetricId = keyof typeof METRICS;
export const METRIC_IDS = Object.keys(METRICS) as MetricId[];
/** Raqamli ustun o'ngga tekislanadi. */
export const isNumber = (id: MetricId) => METRICS[id] !== "text" && METRICS[id] !== "moment";
