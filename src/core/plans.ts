/** Paketlar: narxi va nimalar kirishi bitta joyda. Sahifa, sozlama va bot shundan o'qiydi. */
export const PLANS = [
  { id: "free", price: 0, goods: 5 },
  { id: "start", price: 99_000, goods: 100 },
  { id: "pro", price: 249_000, goods: 1_000 },
  { id: "biznes", price: 490_000, goods: 5_000 },
] as const;
export type PlanId = (typeof PLANS)[number]["id"];
export const isPlan = (v: unknown): v is PlanId => PLANS.some((p) => p.id === v);

/** Har imkoniyat qaysi paketdan boshlanadi. Undan kattasida ham bor. */
export const FEATURES = [
  { id: "calc", from: "free" },
  { id: "ask", from: "free" },
  { id: "advice", from: "start" },
  { id: "digest", from: "start" },
  { id: "rivals", from: "pro" },
  { id: "key", from: "pro" },
  { id: "others", from: "pro" },
  { id: "many", from: "biznes" },
  { id: "staff", from: "biznes", soon: true },
] as const satisfies readonly { id: string; from: PlanId; soon?: true }[];
const rank = (id: PlanId) => PLANS.findIndex((p) => p.id === id);
export const includes = (plan: PlanId, from: PlanId) => rank(plan) >= rank(from);

/** Yillik to'lovda ikki oy bepul. */
export const YEAR_MONTHS = 10;
export const yearly = (price: number) => price * YEAR_MONTHS;
/** Yillik to'lovning bir oyga to'g'ri kelgani, 100 so'mgacha pastga yaxlitlangan. */
export const monthly = (price: number, year: boolean) => (year ? Math.floor(yearly(price) / 12 / 100) * 100 : price);

export interface Use { goods: number; shops: number; /** Uzum kaliti bilan ulangan do'koni bor. */ key: boolean }
/** Odamning hozirgi ishiga yetadigan eng arzon paket. */
export function planFor({ goods, shops, key }: Use): PlanId {
  const need: PlanId = shops > 1 ? "biznes" : key ? "pro" : "free";
  return PLANS.find((p) => includes(p.id, need) && p.goods >= goods)?.id ?? "biznes";
}
