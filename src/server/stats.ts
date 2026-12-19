import type { CostInputs } from "@/core/calc";
import { bestPrice, effectOf, kept, type BestPrice, type Day, type Effect } from "@/core/insight";
import type { Som } from "@/core/money";
import type { PriceChange, PriceDay, Product, SalesDay, User } from "@/db/repo";
import { tashkentDay } from "@/tariffs";
import { resolveInputs } from "./inputs";

export interface Source {
  user: User;
  products: Product[];
  history: (id: number) => PriceDay[];
  changes: PriceChange[];
  sales: SalesDay[];
  /** Do'kon bo'yicha sotuvi to'liq o'qilgan kunlar. */
  read: { shop_id: number; day: string }[];
}
export interface ItemStat {
  id: number;
  title: string;
  variant: string | null;
  kept: Som;
  sold: number;
}
export interface ChangeStat extends PriceChange {
  title: string;
  variant: string | null;
  effect: Effect | null;
  /** Tavsiya qilingan narxning o'zi qo'yilgan. */
  byAdvice: boolean;
}
export interface Stats {
  /** Hamma do'konda o'qilgan kunlar soni. */
  days: number;
  week: { sum: Som; before: Som | null; missed: number } | null;
  daily: { day: string; sum: Som; sold: number }[];
  top: ItemStat[];
  low: ItemStat[];
  changes: ChangeStat[];
  best: (Pick<ItemStat, "id" | "title" | "variant"> & { price: Som; found: Extract<BestPrice, { kind: "best" }> })[];
}

export const STATS_DAYS = 60;
const back = (now: Date, n: number) => tashkentDay(new Date(now.getTime() - n * 86_400_000));
export const statsFrom = (now: Date) => back(now, STATS_DAYS);

/** Narx tarixi va sotuvni bitta kunlik qatorga yig'adi. Sotuv hisobotidagi narx aniqroq, u birinchi olinadi. */
export function daysOf(history: PriceDay[], sales: Map<string, SalesDay>, read: Set<string>, all: string[]): Day[] {
  const prices = new Map(history.map((h) => [h.day, h]));
  return all.map((day) => {
    const h = prices.get(day);
    const s = sales.get(day);
    const steady = h && h.low === h.high ? h.last : null;
    return { day, price: h && h.low !== h.high ? null : (s?.price ?? steady), sold: read.has(day) ? (s?.sold ?? 0) : null, inStock: h?.stock !== 0 };
  });
}

export function statistics(src: Source, now = new Date()): Stats {
  const all = Array.from({ length: STATS_DAYS }, (_, i) => back(now, STATS_DAYS - i));
  const readBy = Map.groupBy(src.read, (r) => r.shop_id);
  const shops = [...new Set(src.products.map((p) => p.shop_id))];
  const readOf = new Map(shops.map((id) => [id, new Set((readBy.get(id) ?? []).map((r) => r.day))]));
  const salesOf = Map.groupBy(src.sales, (s) => s.product_id);
  const full = all.filter((d) => shops.length > 0 && shops.every((id) => readOf.get(id)!.has(d)));

  const rows = src.products.map((p) => {
    const inputs: CostInputs | null = resolveInputs(p, src.user).inputs;
    const days = daysOf(src.history(p.id), new Map((salesOf.get(p.id) ?? []).map((s) => [s.day, s])), readOf.get(p.shop_id)!, all);
    return { p, inputs, days, byDay: new Map(days.map((d) => [d.day, { d, sum: inputs ? kept(inputs, d) : d.sold === 0 ? 0 : null }])) };
  });

  const total = (days: string[]) => {
    let sum = 0, missed = 0, sold = 0;
    for (const r of rows) for (const day of days) {
      const x = r.byDay.get(day)!;
      sold += x.d.sold ?? 0;
      if (x.sum === null) missed += x.d.sold ?? 0;
      else sum += x.sum;
    }
    return { sum, missed, sold };
  };
  const last7 = all.slice(-7);
  const prev7 = all.slice(-14, -7);
  const ready = (days: string[]) => days.every((d) => full.includes(d));
  const [now7, was7] = [total(last7), total(prev7)];
  const week = ready(last7) ? { sum: now7.sum, missed: now7.missed, before: ready(prev7) && was7.missed === 0 && now7.missed === 0 ? was7.sum : null } : null;

  const items = rows.map(({ p, byDay }): ItemStat => {
    const days = last7.map((d) => byDay.get(d)!);
    return { id: p.id, title: p.title, variant: p.variant, sold: days.reduce((a, x) => a + (x.d.sold ?? 0), 0), kept: days.reduce((a, x) => a + (x.sum ?? 0), 0) };
  });
  const byId = new Map(rows.map((r) => [r.p.id, r]));
  return {
    days: full.length,
    week,
    daily: full.slice(-30).map((day) => ({ day, ...total([day]) })).map(({ day, sum, sold }) => ({ day, sum, sold })),
    top: week ? items.filter((i) => i.kept > 0).sort((a, b) => b.kept - a.kept).slice(0, 5) : [],
    low: week ? items.filter((i) => i.kept < 0).sort((a, b) => a.kept - b.kept).slice(0, 5) : [],
    changes: src.changes.slice(0, 30).flatMap((c): ChangeStat[] => {
      const r = byId.get(c.product_id);
      return r ? [{ ...c, title: r.p.title, variant: r.p.variant, effect: r.inputs && effectOf(r.inputs, r.days, c), byAdvice: c.advised !== null && c.advised === c.price }] : [];
    }),
    best: rows.flatMap((r) => {
      const found = r.inputs && bestPrice(r.inputs, r.days, r.p.price);
      return found?.kind === "best" ? [{ id: r.p.id, title: r.p.title, variant: r.p.variant, price: r.p.price, found }] : [];
    }).sort((a, b) => (b.found.best.perDay - (b.found.current?.perDay ?? b.found.best.perDay)) - (a.found.best.perDay - (a.found.current?.perDay ?? a.found.best.perDay))).slice(0, 10),
  };
}
