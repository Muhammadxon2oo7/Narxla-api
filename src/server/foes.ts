import type { Som } from "@/core/money";
import { gapOf } from "@/core/portfolio";
import type { PriceDay, Product, Rival } from "@/db/repo";
import { tashkentDay } from "@/tariffs";
import { rivalShop } from "./rival-shop";
import { rivalView } from "./watch";

/** Bitta raqobatchi do'kon: nechta tovarda to'qnashasiz va u qanday yuradi. */
export interface Foe {
  key: string;
  name: string;
  goods: number;
  /** Shulardan nechtasida u sizdan arzon. */
  cheaper: number;
  /** Siz undan o'rtacha qancha qimmatsiz (bp). Hech bir narxi yangi bo'lmasa, noma'lum. */
  gap: number | null;
  down: number;
  up: number;
  /** Oxirgi marta qachon o'zgartirgan. */
  last: string | null;
}
export interface FoesView {
  foes: Foe[];
  watched: number;
  down: number;
  up: number;
  /** Eng arzon raqobatchidan farq, tovarlar bo'yicha o'rtadagisi (bp). */
  gap: number | null;
  /** Kunma-kun: nechta tovarda sizdan arzon raqobatchi bo'lgan. Narxi ma'lum bo'lmagan kun kirmaydi. */
  days: { day: string; dear: number; of: number }[];
  /** Necha kundan beri kuzatiladi, ko'pi bilan 30. O'zgarishlar soni shu kunlarga tegishli. */
  since: number;
}
export const FOE_DAYS = 30;

/** O'sha kungi yoki undan oldingi oxirgi narx. Birinchi yozuvdan oldin narx noma'lum. */
function along(rows: PriceDay[], axis: string[]): (Som | null)[] {
  let k = 0, last: Som | null = null;
  return axis.map((day) => {
    while (k < rows.length && rows[k]!.day <= day) last = rows[k++]!.last;
    return last;
  });
}

export function foesOf(products: Product[], rivals: Rival[], history: (product: number) => PriceDay[], rivalDays: (rival: number) => PriceDay[], now = new Date()): FoesView {
  const axis = Array.from({ length: FOE_DAYS }, (_, i) => tashkentDay(new Date(now.getTime() - (FOE_DAYS - 1 - i) * 86_400_000)));
  const byId = new Map(products.map((p) => [p.id, p]));
  const tracks = rivals.flatMap((r) => {
    const product = byId.get(r.product_id);
    if (!product) return [];
    const line = along(rivalDays(r.id), axis);
    const moves = line.flatMap((v, i) => (i > 0 && v !== null && line[i - 1] !== null && v !== line[i - 1] ? [v - line[i - 1]!] : []));
    const view = rivalView(r, now.getTime());
    return [{ r, product, line, live: view.fresh && view.in_stock, down: moves.filter((m) => m < 0).length, up: moves.filter((m) => m > 0).length }];
  });

  const foes = [...Map.groupBy(tracks, (x) => { const s = rivalShop(x.r); return s.name === x.r.title && x.r.url ? s.name : s.key; })].map(([, list]): Foe => {
    const live = list.filter((x) => x.live);
    return {
      ...rivalShop(list[0]!.r),
      goods: new Set(list.map((x) => x.product.id)).size,
      cheaper: new Set(live.filter((x) => x.r.price < x.product.price).map((x) => x.product.id)).size,
      gap: live.length === 0 ? null : Math.round(live.reduce((s, x) => s + gapOf(x.product.price, x.r.price), 0) / live.length / 10) * 10,
      down: list.reduce((s, x) => s + x.down, 0),
      up: list.reduce((s, x) => s + x.up, 0),
      last: list.map((x) => (x.r.prev === null || x.r.prev === x.r.price ? null : x.r.changed_at)).filter((x) => x !== null).sort().at(-1) ?? null,
    };
  });

  // Bitta tovarning turlari bitta tovar sanaladi: boshqaruv panelidagi son bilan bir xil.
  const groups = [...Map.groupBy(tracks, (x) => `${x.product.shop_id}:${x.product.external_product}`).values()];
  const mine = new Map([...new Set(tracks.map((x) => x.product.id))].map((id) => [id, along(history(id), axis)]));
  const days = axis.flatMap((day, i) => {
    let dear = 0, of = 0;
    for (const g of groups) {
      const pairs = g.flatMap((x) => {
        const own = mine.get(x.product.id)![i] ?? null;
        const theirs = x.line[i] ?? null;
        return own === null || theirs === null ? [] : [own > theirs];
      });
      if (pairs.length > 0) of++;
      if (pairs.includes(true)) dear++;
    }
    return of === 0 ? [] : [{ day, dear, of }];
  });

  const gaps = [...Map.groupBy(tracks.filter((x) => x.live), (x) => x.product.id).values()].map((l) => gapOf(l[0]!.product.price, Math.min(...l.map((x) => x.r.price)))).sort((a, b) => a - b);
  return {
    foes: foes.sort((a, b) => b.cheaper - a.cheaper || b.down - a.down || b.goods - a.goods || a.name.localeCompare(b.name)),
    watched: tracks.length,
    down: tracks.reduce((s, x) => s + x.down, 0),
    up: tracks.reduce((s, x) => s + x.up, 0),
    gap: gaps.length === 0 ? null : Math.round((gaps[(gaps.length - 1) >> 1]! + gaps[gaps.length >> 1]!) / 20) * 10,
    days,
    since: FOE_DAYS - Math.max(0, axis.findIndex((_, i) => tracks.some((x) => x.line[i] !== null))),
  };
}
