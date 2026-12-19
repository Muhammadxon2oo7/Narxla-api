import { suggest } from "@/core/scenarios";
import { checkOldPrice, guessDiscountStart, type OldPriceCheck } from "@/core/oldPrice";
import { summarize, type ItemState } from "@/core/portfolio";
import type { CostInputs, Breakdown } from "@/core/calc";
import type { Advice, Rule } from "@/core/advice";
import type { PriceChange, PriceDay, Product, Rival, User } from "@/db/repo";
import { resolveInputs, type Resolved } from "./inputs";
import { adviceFor, rivalView, today, type RivalView } from "./watch";

export interface ItemView {
  id: number;
  title: string;
  variant: string | null;
  price: number;
  stock: number | null;
  sold30: number | null;
  state: ItemState;
  result: Breakdown | null;
  floor: number | null;
  suggested: { price: number; margin: number; reduced: boolean } | null;
  origins: Resolved["origins"];
  missing: Resolved["missing"];
  approximate: boolean;
  oldPrice: OldPriceCheck["status"];
  trend: number[];
  /** Shu tovardan arzon sotayotgan eng arzon raqobatchi. */
  rival: number | null;
}
export interface BoardView {
  items: ItemView[];
  counts: Record<ItemState, number>;
  left30: number | null;
  covered: number;
  oldPriceRisks: number;
}

const label = (h: PriceDay[]) => h.map((d) => ({ day: d.day, low: d.low }));

export function oldPriceOf(p: Product, history: PriceDay[]): OldPriceCheck {
  const days = label(history);
  return checkOldPrice(days, p.price, p.old_price, p.discount_start ?? guessDiscountStart(days, p.price));
}

export function board(user: User, products: Product[], historyOf: (id: number) => PriceDay[], rivals?: Map<number, { rival: number | null }>): BoardView {
  const resolved = new Map(products.map((p) => [p.id, resolveInputs(p, user)]));
  const summary = summarize(products.map((p) => ({ id: String(p.id), price: p.price, inputs: resolved.get(p.id)!.inputs, sold30: p.sold30 })));
  const byId = new Map(products.map((p) => [String(p.id), p]));
  let risks = 0;
  const items = summary.items.map((j): ItemView => {
    const p = byId.get(j.id)!;
    const r = resolved.get(p.id)!;
    const history = historyOf(p.id);
    const oldPrice = oldPriceOf(p, history).status;
    if (oldPrice === "too_high") risks++;
    return {
      id: p.id,
      title: p.title,
      variant: p.variant,
      price: p.price,
      stock: p.stock,
      sold30: p.sold30,
      state: j.state,
      result: j.result,
      floor: j.floor,
      suggested: r.inputs ? suggest(r.inputs, user.margin) : null,
      origins: r.origins,
      missing: r.missing,
      approximate: r.approximate,
      oldPrice,
      trend: history.slice(-30).map((d) => d.last),
      rival: rivals?.get(p.id)?.rival ?? null,
    };
  });
  return { items, counts: summary.counts, left30: summary.left30, covered: summary.coveredItems, oldPriceRisks: risks };
}

export interface ProductView extends ItemView {
  /** Tannarxdan boshqa hamma raqam tayyor; null: komissiya ham noma'lum. */
  base: CostInputs | null;
  cost: number | null;
  uzumCost: number | null;
  history: PriceDay[];
  shownOldPrice: number | null;
  discountStart: string | null;
  litres: number | null;
  categoryId: number | null;
  categoryName: string | null;
  rule: Rule;
  rivals: RivalView[];
  dayStart: number;
  movesToday: number;
  /** Server vaqti: brauzer soati noto'g'ri bo'lsa ham tavsiya o'zgarmasin. */
  now: number;
  advice: Advice;
}
export interface Watch {
  rivals: Rival[];
  changes: PriceChange[];
}

export function productView(user: User, p: Product, history: PriceDay[], watch: Watch = { rivals: [], changes: [] }, now = new Date()): ProductView {
  const item = board(user, [p], () => history).items[0]!;
  return {
    ...item,
    base: resolveInputs({ ...p, cost: p.cost ?? p.uzum_cost ?? 0 }, user).inputs,
    cost: p.cost,
    uzumCost: p.uzum_cost || null,
    history,
    shownOldPrice: p.old_price,
    discountStart: p.discount_start,
    litres: p.litres,
    categoryId: p.category_id,
    categoryName: p.category_name,
    rule: p.rule,
    rivals: watch.rivals.map((r) => rivalView(r, now.getTime())),
    ...today(p, watch.changes, now),
    now: now.getTime(),
    advice: adviceFor(user, p, watch.rivals, watch.changes, now),
  };
}
