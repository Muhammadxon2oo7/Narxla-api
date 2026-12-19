import { breakdown, floorPrice, type Breakdown, type CostInputs } from "./calc";
import type { Som } from "./money";
import { THIN_MARGIN, verdictOf, type Verdict } from "./scenarios";

export type ItemState = Verdict | "unknown";

export interface PortfolioItem {
  id: string;
  price: Som;
  /** null: tannarx yoki komissiya yo'q, hisoblab bo'lmaydi. */
  inputs: CostInputs | null;
  /** Oxirgi 30 kunda sotilgani; noma'lum bo'lsa null. */
  sold30: number | null;
}

export interface Judged {
  id: string;
  state: ItemState;
  result: Breakdown | null;
  floor: Som | null;
}

export interface Summary {
  items: Judged[];
  counts: Record<ItemState, number>;
  /** Savdo soni ma'lum tovarlar bo'yicha 30 kunlik qolgan pul; hech biri ma'lum bo'lmasa null. */
  left30: Som | null;
  /** left30 nechta tovarni qamragan. */
  coveredItems: number;
}

const ORDER: Record<ItemState, number> = { loss: 0, attention: 1, unknown: 2, ok: 3 };

export function judge(item: PortfolioItem): Judged {
  if (!item.inputs) return { id: item.id, state: "unknown", result: null, floor: null };
  const result = breakdown(item.inputs, item.price);
  const floor = floorPrice(item.inputs);
  return { id: item.id, state: verdictOf(result, THIN_MARGIN), result, floor: floor.ok ? floor.price : null };
}

/** Tovarlarni tekshiradi, eng muhimini tepaga qo'yadi. */
export function summarize(list: PortfolioItem[]): Summary {
  const counts: Record<ItemState, number> = { loss: 0, attention: 0, unknown: 0, ok: 0 };
  let left = 0;
  let covered = 0;
  const items = list.map((item) => {
    const j = judge(item);
    counts[j.state]++;
    if (j.result && item.sold30 !== null) {
      left += j.result.profit * item.sold30;
      covered++;
    }
    return { j, weight: j.result && item.sold30 ? j.result.profit * item.sold30 : 0 };
  });
  items.sort((a, b) => ORDER[a.j.state] - ORDER[b.j.state] || a.weight - b.weight || a.j.id.localeCompare(b.j.id));
  return { items: items.map((x) => x.j), counts, left30: covered > 0 ? left : null, coveredItems: covered };
}

/** Ro'yxat saralanadigan holatlar; manzildagi ?f= ham shundan. */
export const FILTERS = ["loss", "attention", "unknown", "ok", "promo"] as const;
export type Filter = (typeof FILTERS)[number];
