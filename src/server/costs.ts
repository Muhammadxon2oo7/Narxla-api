import type { Product } from "@/db/repo";

export interface CostAsk {
  /** Tannarx shu tovarga yoziladi. `all`: hamma turiga birdan. */
  id: number;
  all: boolean;
  title: string;
  note: string | null;
  variants: number;
  price: number;
  sold: number;
}
/** Tannarxi yo'q tovarlar, eng ko'p sotilgani tepada. Bir qismi yozilgan bo'lsa, yozilgani ustidan o'tmaslik uchun turlari alohida so'raladi. */
export function missingCosts(products: Product[]): CostAsk[] {
  const none = (p: Product) => p.cost === null && !p.uzum_cost;
  return [...Map.groupBy(products, (p) => `${p.shop_id}:${p.external_product}`).values()]
    .flatMap((group): CostAsk[] => {
      const empty = group.filter(none);
      if (empty.length === 0) return [];
      const ask = (p: Product, all: boolean): CostAsk => ({ id: p.id, all, title: p.title, note: p.variant, variants: 1, price: p.price, sold: p.sold30 ?? 0 });
      if (empty.length < group.length) return empty.map((p) => ask(p, false));
      return [{ ...ask(group[0]!, group.length > 1), note: group.length > 1 ? null : group[0]!.variant, variants: group.length, price: Math.min(...group.map((p) => p.price)), sold: group.reduce((s, p) => s + (p.sold30 ?? 0), 0) }];
    })
    .sort((a, b) => b.sold - a.sold || a.id - b.id);
}
