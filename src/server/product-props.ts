import type { PriceDay, Product, User } from "@/db/repo";
import type { MarketPack } from "@/market";
import { category, feePack } from "@/tariffs";
import { productView, type Watch } from "./board";
import { productMarket } from "./market-view";
import { pickedCategory } from "./picked";
import { popularCategories } from "./popular";
import { proofOf, type Source } from "./stats";

export function productProps(user: User, p: Product, history: PriceDay[], watch: Watch, variants: Product[], pack: MarketPack, sold: Pick<Source, "sales" | "read">, now = new Date()) {
  const c = p.category_id === null ? null : category(p.category_id);
  const popular = popularCategories(user.lang);
  return {
    view: productView(user, p, history, watch, now, variants),
    proof: proofOf({ user, products: [p], history: () => history, changes: watch.changes, sales: sold.sales.filter((s) => s.product_id === p.id), read: sold.read }, now),
    fees: feePack(),
    market: productMarket(pack, p, user.lang),
    margin: user.margin,
    popular,
    category: popular.find((x) => x.id === c?.id) ?? (c && pickedCategory(c, user.lang)),
  };
}
