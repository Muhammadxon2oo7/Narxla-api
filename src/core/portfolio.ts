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

/** Boshqa narxdan necha foiz farq qiladi, o'ndan bir foizgacha yaxlitlangan (bp). */
export const gapOf = (price: Som, than: Som): number => Math.round(((price - than) * 1_000) / than) * 10;
/** Turlari bor tovarning farqi. Raqobatchisi bor turlarda eng qimmat turgani. O'xshashida esa eng arzon turlar solishtiriladi: 10 juftlik to'plam 3 juftlik narxiga qo'yilmaydi. */
export function groupGap(items: { price: Som; low: Som | null }[], alike: Som | null): number | null {
  const own = items.filter((i) => i.low !== null).map((i) => gapOf(i.price, i.low!));
  return own.length > 0 ? Math.max(...own) : alike === null ? null : gapOf(Math.min(...items.map((i) => i.price)), alike);
}

/** Ro'yxat saralanadigan holatlar; manzildagi ?f= ham shundan. Avval bozordagi o'rni, keyin foydasi. */
export const FILTERS = ["dear", "raise", "above", "ending", "bare", "loss", "attention", "unknown", "ok", "promo"] as const;
export type Filter = (typeof FILTERS)[number];

/** Ro'yxat qatori haqida saralashga yetadigan narsa. */
export interface Sortable {
  state: ItemState;
  items: { price: Som; low: Som | null; to: Som | null; promo: unknown; stock?: number | null; sold30?: number | null }[];
  kin?: { price: Som; few?: number | null } | undefined;
}
/** Hozirgi sotuvda qoldiq shuncha kunga yetmasa, tugayapti. */
export const ENDING_DAYS = 7;
export const isEnding = (i: { stock?: number | null; sold30?: number | null }) => i.stock != null && Boolean(i.sold30) && i.stock * 30 < i.sold30! * ENDING_DAYS;
/** Paneldagi son ham, jadvaldagi ro'yxat ham shu bitta qoidadan chiqadi: bosilganda boshqa son ko'rinmaydi. */
export function inFilter(g: Sortable, f: Filter | null): boolean {
  if (f === null) return true;
  if (f === "dear") return g.items.some((i) => i.low !== null && i.price > i.low);
  if (f === "raise") return g.items.some((i) => i.low !== null && i.to !== null && i.to > i.price);
  if (f === "bare") return g.items.every((i) => i.low === null);
  // O'ndan bir farq oddiy hol: undan qimmatrog'i ajratiladi.
  if (f === "above") return g.kin !== undefined && !g.kin.few && Math.min(...g.items.map((i) => i.price)) * 10 > g.kin.price * 11;
  if (f === "ending") return g.items.some(isEnding);
  if (f === "promo") return g.items.some((i) => i.promo !== null);
  return g.state === f;
}
