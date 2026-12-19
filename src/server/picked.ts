import type { Category } from "@/tariffs";
import type { PickedCategory } from "@/ui/category-picker";

/** Toifani ekran shakliga keltiradi. Uzum omboriga olinmasa, o'zi yetkazish stavkasi ko'rsatiladi. */
export function pickedCategory(c: Category, name?: string): PickedCategory | null {
  const { fbo, fbs, dbs } = c.rates;
  const commission = fbo ?? fbs ?? dbs;
  if (commission === null) return null;
  return { id: c.id, name: name ?? c.path.at(-1)!, path: c.path.slice(0, -1).slice(-2).join(", "), commission, selfDelivery: fbo === null && fbs === null };
}
