import type { Product } from "@/db/repo";
import { doubtfulCost, knownCost } from "./inputs";

export interface CostAsk {
  /** Tannarx shu tovarga yoziladi. `all`: hamma turiga birdan. */
  id: number;
  all: boolean;
  title: string;
  note: string | null;
  variants: number;
  price: number;
  sold: number;
  /** Kabinetda yozilgan, lekin zarar chiqaradigan son: to'g'rimi, so'raladi. */
  cabinet: number | null;
}
/** Tannarxi yo'q tovarlar, eng ko'p sotilgani tepada. Bir qismi yozilgan bo'lsa, yozilgani ustidan o'tmaslik uchun turlari alohida so'raladi. */
export function missingCosts(products: Product[]): CostAsk[] {
  const none = (p: Product) => knownCost(p) === null;
  return [...Map.groupBy(products, (p) => `${p.shop_id}:${p.external_product}`).values()]
    .flatMap((group): CostAsk[] => {
      const empty = group.filter(none);
      if (empty.length === 0) return [];
      const ask = (p: Product, all: boolean): CostAsk => ({ id: p.id, all, title: p.title, note: p.variant, variants: 1, price: p.price, sold: p.sold30 ?? 0, cabinet: doubtfulCost(p) });
      if (empty.length < group.length) return empty.map((p) => ask(p, false));
      const said = new Set(group.map(doubtfulCost));
      return [{ ...ask(group[0]!, group.length > 1), cabinet: said.size === 1 ? [...said][0]! : null, note: group.length > 1 ? null : group[0]!.variant, variants: group.length, price: Math.min(...group.map((p) => p.price)), sold: group.reduce((s, p) => s + (p.sold30 ?? 0), 0) }];
    })
    .sort((a, b) => b.sold - a.sold || a.id - b.id);
}
