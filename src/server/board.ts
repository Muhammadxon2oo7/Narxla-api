import { floorRange, maxDiscount, suggest } from "@/core/scenarios";
import { checkOldPrice, guessDiscountStart, type OldPriceCheck } from "@/core/oldPrice";
import { summarize, type ItemState } from "@/core/portfolio";
import type { CostInputs, Breakdown } from "@/core/calc";
import type { PriceDay, Product, User } from "@/db/repo";
import { ASSUMPTION_RANGES, resolveInputs, type Resolved } from "./inputs";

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

export function board(user: User, products: Product[], historyOf: (id: number) => PriceDay[]): BoardView {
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
    };
  });
  return { items, counts: summary.counts, left30: summary.left30, covered: summary.coveredItems, oldPriceRisks: risks };
}

export interface ProductView extends ItemView {
  inputs: CostInputs | null;
  range: { low: number; high: number } | null;
  maxDiscount: number | null;
  old: OldPriceCheck;
  shownOldPrice: number | null;
  discountStart: string | null;
  history: PriceDay[];
  costAt: string | null;
  litres: number | null;
  categoryId: number | null;
  categoryName: string | null;
}

export function productView(user: User, p: Product, history: PriceDay[]): ProductView {
  const item = board(user, [p], () => history).items[0]!;
  const { inputs, origins } = resolveInputs(p, user);
  const ranges = [ASSUMPTION_RANGES.ads, ...(origins.returns === "assumed" ? [ASSUMPTION_RANGES.returns] : [])];
  return {
    ...item,
    inputs,
    range: inputs ? floorRange(inputs, ranges) : null,
    maxDiscount: inputs ? maxDiscount(inputs, p.price) : null,
    old: oldPriceOf(p, history),
    shownOldPrice: p.old_price,
    discountStart: p.discount_start,
    history,
    costAt: p.cost_at,
    litres: p.litres,
    categoryId: p.category_id,
    categoryName: p.category_name,
  };
}
