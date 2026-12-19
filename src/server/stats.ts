import { breakdown, COST_KEYS, type CostInputs, type CostKey } from "@/core/calc";
import { bestPrice, effectOf, kept, type BestPrice, type Day, type Effect } from "@/core/insight";
import type { Market } from "@/core/market";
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
  /** Nechta turi birlashtirilgan. */
  variants: number;
  kept: Som;
  sold: number;
}
/** Bitta tovarning savdosi. Jami soni va qaytgani marketning o'zida yozilgan, yozilmagan bo'lsa null. */
export interface Seller { id: number; title: string; sold: number; revenue: Som; soldAll: number | null; returned: number | null }
export interface ChangeStat extends PriceChange {
  title: string;
  variant: string | null;
  effect: Effect | null;
  /** Oldingi narxda foyda qolardi. Aks holda unga qaytish taklif qilinmaydi. */
  wasGood: boolean;
  /** Tavsiya qilingan narxning o'zi qo'yilgan. */
  byAdvice: boolean;
}
/** 30 kunlik savdo hozirgi narx va xarajatda nimalarga bo'linadi. Yig'indi savdoga so'migacha teng. */
export interface Month {
  revenue: Som;
  left: Som;
  sold: number;
  /** Tannarxi yoki komissiyasi noma'lum bo'lgani uchun kirmagan sotuvlar. */
  missed: number;
  parts: { key: CostKey; sum: Som }[];
  items: ItemStat[];
  /** Tannarxidan qat'i nazar hamma sotuv: foyda hisoblanmasa ham savdo ko'rinadi. */
  all: { revenue: Som; sold: number; sellers: Seller[] };
  /** Bir nechta marketda sotilsa, har birida qancha qolishi. */
  markets: { market: Market; revenue: Som; left: Som; sold: number }[];
  /** Foydaning kamida 80 foizini beradigan eng kam tovar soni va ularning haqiqiy ulushi, foizda. */
  main: number;
  mainShare: number;
}
/** Bitta kun: qolgan foyda, savdo va sotilgan son. */
export interface SeriesDay { day: string; sum: Som; revenue: Som; sold: number; /** Tannarxi yozilmagani uchun foydaga kirmagan sotuvlar. */ missed: number }
export interface Stats {
  month: Month | null;
  /** Kunlik sotuvi o'qiladigan do'kon bor (hozircha Uzum). */
  live: boolean;
  /** Hamma do'konda o'qilgan kunlar soni. */
  days: number;
  week: { sum: Som; before: Som | null; missed: number } | null;
  daily: { day: string; sum: Som; sold: number }[];
  /** Hamma o'qilgan kunlar, 60 tagacha: asosiy grafik uchun. */
  series: SeriesDay[];
  changes: ChangeStat[];
  best: ({ id: number; title: string; variant: string | null; price: Som; found: Extract<BestPrice, { kind: "best" }> })[];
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

export function month(products: Product[], user: User): Month | null {
  const known = products.filter((p) => p.sold30 !== null);
  if (known.length === 0) return null;
  const parts = new Map<CostKey, Som>(COST_KEYS.map((k) => [k, 0]));
  const items = new Map<string, ItemStat>();
  const markets = new Map<Market, Month["markets"][number]>();
  const sellers = new Map<string, Seller>();
  let revenue = 0, left = 0, sold = 0, missed = 0;
  for (const p of known) {
    const n = p.sold30!;
    const inputs = resolveInputs(p, user).inputs;
    const key = `${p.shop_id}:${p.external_product}`;
    const s = sellers.get(key) ?? { id: p.id, title: p.title, sold: 0, revenue: 0, soldAll: null, returned: null };
    sellers.set(key, { ...s, sold: s.sold + n, revenue: s.revenue + p.price * n, soldAll: p.sold_all == null ? s.soldAll : (s.soldAll ?? 0) + p.sold_all, returned: p.returned_all == null ? s.returned : (s.returned ?? 0) + p.returned_all });
    if (n === 0) continue;
    if (!inputs) { missed += n; continue; }
    const b = breakdown(inputs, p.price);
    for (const k of COST_KEYS) parts.set(k, parts.get(k)! + b.parts[k] * n);
    revenue += p.price * n;
    left += b.profit * n;
    sold += n;
    const m = markets.get(p.marketplace) ?? { market: p.marketplace, revenue: 0, left: 0, sold: 0 };
    markets.set(p.marketplace, { ...m, revenue: m.revenue + p.price * n, left: m.left + b.profit * n, sold: m.sold + n });
    const item = items.get(key) ?? { id: p.id, title: p.title, variants: 0, kept: 0, sold: 0 };
    items.set(key, { ...item, variants: item.variants + 1, kept: item.kept + b.profit * n, sold: item.sold + n });
  }
  const list = [...items.values()].sort((a, b) => b.kept - a.kept || a.id - b.id);
  const gain = list.reduce((s, i) => s + Math.max(0, i.kept), 0);
  let sum = 0, main = 0;
  for (const i of list) {
    if (gain === 0 || sum * 10 >= gain * 8) break;
    sum += i.kept;
    main++;
  }
  const moving = [...sellers.values()].filter((s) => s.sold > 0).sort((a, b) => b.revenue - a.revenue || a.id - b.id);
  const all = { revenue: moving.reduce((s, x) => s + x.revenue, 0), sold: moving.reduce((s, x) => s + x.sold, 0), sellers: moving };
  return { revenue, left, sold, missed, all, items: list, main, mainShare: gain === 0 ? 0 : Math.floor((sum * 100) / gain), markets: [...markets.values()].sort((a, b) => b.left - a.left), parts: [...parts].filter(([, v]) => v !== 0).map(([key, v]) => ({ key, sum: v })).sort((a, b) => b.sum - a.sum) };
}

/** Bitta tovarning sinalgani: oxirgi narx o'zgarishi nima bergani va qaysi narxda ko'proq foyda qolgani. */
export interface Proof {
  last: ChangeStat | null;
  best: Stats["best"][number] | null;
}
export function proofOf(src: Source, now = new Date()): Proof {
  const { changes, best } = statistics(src, now);
  return { last: changes[0] ?? null, best: best[0] ?? null };
}

export function statistics(src: Source, now = new Date()): Stats {
  const all = Array.from({ length: STATS_DAYS }, (_, i) => back(now, STATS_DAYS - i));
  const readBy = Map.groupBy(src.read, (r) => r.shop_id);
  // Kalitsiz do'konda kunlik sotuv yo'q. U kunma-kun hisobni to'xtatib qo'ymasin.
  const daily = src.products.filter((p) => p.marketplace === "uzum" && !p.by_hand);
  const shops = [...new Set(daily.map((p) => p.shop_id))];
  const readOf = new Map(shops.map((id) => [id, new Set((readBy.get(id) ?? []).map((r) => r.day))]));
  const salesOf = Map.groupBy(src.sales, (s) => s.product_id);
  const full = all.filter((d) => shops.length > 0 && shops.every((id) => readOf.get(id)!.has(d)));

  const rows = daily.map((p) => {
    const inputs: CostInputs | null = resolveInputs(p, src.user).inputs;
    const days = daysOf(src.history(p.id), new Map((salesOf.get(p.id) ?? []).map((s) => [s.day, s])), readOf.get(p.shop_id)!, all);
    return { p, inputs, days, byDay: new Map(days.map((d) => [d.day, { d, sum: inputs ? kept(inputs, d) : d.sold === 0 ? 0 : null }])) };
  });

  const total = (days: string[]) => {
    let sum = 0, missed = 0, sold = 0, revenue = 0;
    for (const r of rows) for (const day of days) {
      const x = r.byDay.get(day)!;
      sold += x.d.sold ?? 0;
      revenue += (x.d.sold ?? 0) * (x.d.price ?? r.p.price);
      if (x.sum === null) missed += x.d.sold ?? 0;
      else sum += x.sum;
    }
    return { sum, missed, sold, revenue };
  };
  const last7 = all.slice(-7);
  const prev7 = all.slice(-14, -7);
  const ready = (days: string[]) => days.every((d) => full.includes(d));
  const [now7, was7] = [total(last7), total(prev7)];
  const week = ready(last7) ? { sum: now7.sum, missed: now7.missed, before: ready(prev7) && was7.missed === 0 && now7.missed === 0 ? was7.sum : null } : null;

  const byId = new Map(rows.map((r) => [r.p.id, r]));
  const series = full.map((day): SeriesDay => { const { sum, revenue, sold, missed } = total([day]); return { day, sum, revenue, sold, missed }; });
  return {
    month: month(src.products, src.user),
    live: shops.length > 0,
    days: full.length,
    week,
    daily: series.slice(-30).map(({ day, sum, sold }) => ({ day, sum, sold })),
    series,
    changes: src.changes.filter((c) => byId.has(c.product_id)).slice(0, 30).flatMap((c): ChangeStat[] => {
      const r = byId.get(c.product_id);
      return r ? [{ ...c, title: r.p.title, variant: r.p.variant, effect: r.inputs && effectOf(r.inputs, r.days, c), wasGood: r.inputs !== null && breakdown(r.inputs, c.was).profit > 0, byAdvice: c.advised !== null && c.advised === c.price }] : [];
    }),
    best: rows.flatMap((r) => {
      const found = r.inputs && bestPrice(r.inputs, r.days, r.p.price);
      // Zarar bergan narx eng yaxshisi bo'lsa ham tavsiya qilinmaydi.
      return found?.kind === "best" && found.best.perDay > 0 ? [{ id: r.p.id, title: r.p.title, variant: r.p.variant, price: r.p.price, found }] : [];
    }).sort((a, b) => (b.found.best.perDay - (b.found.current?.perDay ?? b.found.best.perDay)) - (a.found.best.perDay - (a.found.current?.perDay ?? a.found.best.perDay))).slice(0, 10),
  };
}
