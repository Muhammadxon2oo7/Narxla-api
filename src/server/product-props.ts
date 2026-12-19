import type { PriceDay, Product, User } from "@/db/repo";
import { category, feePack } from "@/tariffs";
import { productView } from "./board";
import { pickedCategory } from "./picked";
import { popularCategories } from "./popular";

export function productProps(user: User, p: Product, history: PriceDay[]) {
  const c = p.category_id === null ? null : category(p.category_id);
  const popular = popularCategories(user.lang);
  return {
    view: productView(user, p, history),
    fees: feePack(),
    margin: user.margin,
    popular,
    category: popular.find((x) => x.id === c?.id) ?? (c && pickedCategory(c, user.lang)),
  };
}
