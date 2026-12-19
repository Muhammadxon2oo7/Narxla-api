import type { Product } from "@/db/repo";
import type { Lang } from "@/i18n";
import { GOODS, marketOf, marketView, typeChange, type MarketPack, type MarketView, type TypeChange } from "@/market";

export const productMarket = (pack: MarketPack, p: Product, lang: Lang): MarketView => {
  const { code, group } = marketOf(p);
  return marketView(pack, code, group, lang);
};

export interface MarketTypes {
  types: (TypeChange & { count: number })[];
  all: TypeChange | null;
  month: string;
}
/** Do'kondagi tovar turlari bozorda qanday o'zgargani. Turlar emas, tovarlar sanaladi; ko'p uchragani tepada. */
export function marketTypes(pack: MarketPack, products: Product[], lang: Lang): MarketTypes | null {
  const counts = new Map<string, Set<string>>();
  for (const p of products) {
    const item = marketOf(p).code?.item;
    if (item) counts.set(item, (counts.get(item) ?? new Set()).add(`${p.shop_id}:${p.external_product}`));
  }
  const types = [...counts].flatMap(([code, set]) => {
    const t = typeChange(pack, code, lang);
    return t ? [{ ...t, count: set.size }] : [];
  });
  if (types.length === 0) return null;
  return { types: types.sort((a, b) => b.count - a.count || b.year - a.year), all: typeChange(pack, GOODS, lang), month: pack.index.months.at(-1)! };
}
