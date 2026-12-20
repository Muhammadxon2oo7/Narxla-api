import { atMost, raise } from "@/analysis/shared";
import type { Impact } from "@/analysis/types";
import { inFilter } from "@/core/portfolio";
import type { Som } from "@/core/money";
import type { Product, Rival, RivalSource } from "@/db/repo";
import { board, groupCounts, grouped, type BoardView, type GroupView } from "./board";
import { kinBrief, type KinReader } from "./kin";
import type { Demand } from "./offers";
import { statistics, type Source } from "./stats";
import { todo } from "./todo";
import { rivalView, type Watched } from "./watch";
import { rivalLabel } from "./rival-shop";

/** Tovar bozorda qayerda turibdi: bitta qator, bitta o'q. */
export interface Place {
  id: number;
  title: string;
  variant: string | null;
  price: Som;
  low: Som;
  high: Som;
  live: number;
  floor: Som | null;
  to: Som | null;
}
/** Raqobatchi narxining oxirgi o'zgarishi. */
export interface Move {
  id: number;
  product: number;
  title: string;
  seller: string;
  was: Som;
  now: Som;
  at: string;
  yours: Som;
}
export interface Overview {
  /** Har biri jadvaldagi shu nomli saralash soniga teng. */
  dear: number;
  raise: number;
  loss: number;
  bare: number;
  groups: number;
  /** Shu tovarlarga bog'liq 30 kunlik pul. Savdo soni noma'lum bo'lsa null. */
  worth: { dear: Impact | null; raise: Impact | null; loss: Impact | null };
  /** Eng ko'p pul turgan masala: sahifa shu gap bilan boshlanadi. */
  lead: "dear" | "raise" | "loss" | null;
  /** Kuzatuvdagi raqobatchilar va ulardan hozir sotayotganlari. `seen`: eng yangi narx o'qilgan vaqt. */
  rivals: { all: number; live: number; seen: string | null };
  /** Raqobatchi kuzatilmasa ham ma'lum: 30 kunda sotilgani, tushumi va tugayotganlari. */
  sold30: number | null;
  /** Taxminiy tushum. Kunlik sotuvi o'qilgan do'konda null: aniq son chizmada turadi. */
  income30: Som | null;
  ending: number;
  above: number;
  /** Tannarxi yozilmagan tovarlar. */
  nocost: number;
  left30: Som | null;
  places: Place[];
  moves: Move[];
  /** Solishtirilgan o'xshash tovarlar soni. */
  kin: number;
}
/** Bundan eski o'zgarish yangilik emas. */
const NEWS_DAYS = 14;

export function overview(view: BoardView, groups: GroupView[], products: Product[], rivals: Rival[], now = new Date(), kin = 0): Overview {
  const count = (f: "dear" | "raise" | "loss" | "bare" | "ending" | "above") => groups.filter((g) => inFilter(g, f)).length;
  const byId = new Map(products.map((p) => [p.id, p]));
  const places = view.items.flatMap((i): Place[] =>
    i.rival === null ? [] : [{ id: i.id, title: i.title, variant: i.variant, price: i.price, low: i.rival, high: i.high!, live: i.live, floor: i.floor, to: i.to }],
  );
  const moves = rivals.flatMap((r): Move[] => {
    const p = byId.get(r.product_id);
    if (!p || r.prev === null || r.prev === r.price || r.changed_at === null || now.getTime() - Date.parse(r.changed_at) > NEWS_DAYS * 86_400_000) return [];
    return [{ id: r.id, product: p.id, title: p.title, seller: rivalLabel(r), was: r.prev, now: r.price, at: r.changed_at, yours: p.price }];
  });
  // Bitta do'kon tovarning hamma turini birga o'zgartirsa, bu bitta yangilik.
  const news = [...new Map(moves.map((m) => [`${m.seller}|${byId.get(m.product)!.external_product}|${m.was}|${m.now}`, m])).values()];
  const sold = view.items.filter((i) => i.result && i.sold30);
  const worth = {
    dear: atMost("risk", sold.reduce((s, i) => s + (i.rival !== null && i.price > i.rival ? Math.max(0, i.result!.profit) * i.sold30! : 0), 0)),
    raise: raise(sold.flatMap((i) => (i.rival !== null && i.to !== null && i.to > i.price && i.gain !== null ? [{ now: i.result!.profit, then: i.gain, sold: i.sold30 }] : []))),
    loss: atMost("cost", -sold.reduce((s, i) => s + Math.min(0, i.result!.profit) * i.sold30!, 0)),
  };
  const lead = (["loss", "dear", "raise"] as const).filter((k) => worth[k]).sort((a, b) => worth[b]!.high - worth[a]!.high)[0] ?? null;
  const counted = view.items.filter((i) => i.sold30 !== null);
  return {
    worth, lead, kin,
    ending: count("ending"), above: count("above"), nocost: groups.filter((g) => g.items.some((i) => i.need === "cost")).length,
    sold30: counted.length > 0 ? counted.reduce((s, i) => s + i.sold30!, 0) : null,
    income30: counted.length > 0 ? counted.reduce((s, i) => s + i.sold30! * i.price, 0) : null,
    dear: count("dear"), raise: count("raise"), loss: count("loss"), bare: count("bare"), groups: groups.length,
    rivals: { all: rivals.length, live: view.items.reduce((s, i) => s + i.live, 0), seen: rivals.map((r) => r.seen_at).sort().at(-1) ?? null },
    left30: view.left30,
    // Tepada bozordan eng qimmat turgani: xaridorni birinchi o'sha yo'qotadi.
    places: places.sort((a, b) => b.price / b.low - a.price / a.low || a.id - b.id),
    moves: news.sort((a, b) => (a.at < b.at ? 1 : -1)),
  };
}

/** Panel va jadval uchun hammasi. Namuna do'kon ham, haqiqiysi ham shu bitta yo'ldan o'tadi. */
export function shopView(src: Source & { advices: Map<number, Watched>; rivals: Rival[]; kin?: KinReader }, now = new Date()) {
  const view = board(src.user, src.products, src.history, src.advices, now);
  const groups = grouped(view);
  const productOf = new Map(src.products.map((p) => [p.id, p]));
  const alike = new Set<string>();
  for (const g of src.kin ? groups : []) {
    const seen = src.kin!(productOf.get(g.items[0]!.id)!);
    for (const o of seen?.list ?? []) alike.add(o.url!);
    const kin = kinBrief(seen);
    // Bozor narxi hamma joyda bitta: tavsiya chiqqan oraliqning o'rtasi.
    const fair = Math.min(...g.items.flatMap((i) => src.advices.get(i.id)?.worth?.mid ?? []));
    if (kin) g.kin = Number.isFinite(fair) ? { ...kin, price: fair, few: null } : kin;
    if (seen?.own?.image) g.image = seen.own.image;
  }
  const { week, daily, series, month, changes } = statistics(src, now);
  // Kichik chizmalar: sotuv 5 kundan jamlanadi. Kam sotiladigan tovarda chiziq yo'nalish emas, tasodifni ko'rsatardi: u chizilmaydi.
  const last = series.slice(-30).map((d) => d.day);
  const place = new Map(last.map((d, i) => [d, Math.floor((i * 6) / last.length)]));
  const groupOf = new Map(view.items.map((i) => [i.id, i.group]));
  const trends = new Map<string, number[]>();
  for (const s of last.length >= 20 ? src.sales : []) {
    const [g, at] = [groupOf.get(s.product_id), place.get(s.day)];
    if (g === undefined || at === undefined) continue;
    const list = trends.get(g) ?? trends.set(g, Array<number>(6).fill(0)).get(g)!;
    list[at]! += s.sold;
  }
  for (const [k, l] of trends) if (l.reduce((a, b) => a + b, 0) < 10) trends.delete(k);
  for (const g of groups) { const trend = trends.get(g.key); if (trend) g.trend = trend; }
  const gain = (month?.items ?? []).filter((i) => i.kept > 0);
  const all = gain.reduce((s, i) => s + i.kept, 0);
  // Tannarxi yozilmagan sotuv ko'proq bo'lsa, foyda ro'yxati yarim bo'lardi: o'shanda eng ko'p sotilgani ko'rsatiladi.
  const bare = month !== null && month.missed > month.sold;
  const most = groups.map((g) => ({ g, sold: g.items.reduce((s, i) => s + (i.sold30 ?? 0), 0) })).filter((x) => x.sold > 0).sort((a, b) => b.sold - a.sold);
  const soldOf = new Map(most.map((x) => [x.g.key, x.sold]));
  if (bare) groups.sort((a, b) => Number(b.state === "loss") - Number(a.state === "loss") || (soldOf.get(b.key) ?? 0) - (soldOf.get(a.key) ?? 0));
  const tops = bare ? most.slice(0, 5).map(({ g, sold }) => ({ id: g.items[0]!.id, title: g.title, kept: 0, sold, share: 0, trend: g.trend ?? [] })) : gain.slice(0, 5).map((i) => ({ id: i.id, title: i.title, kept: i.kept, sold: i.sold, share: Math.round((i.kept * 100) / all), trend: trends.get(groupOf.get(i.id)!) ?? [] }));
  // Sotilayotgan tovarlar ichida kamchiligi ko'ringanlari: avval ko'p sotiladigani, chunki unda tuzatishning foydasi katta.
  const weak = groups.filter((g) => g.kin?.factor).sort((a, b) => (soldOf.get(b.key) ?? 0) - (soldOf.get(a.key) ?? 0)).slice(0, 6).map((g) => ({ id: g.items[0]!.id, title: g.title, image: g.image ?? null, sold: soldOf.get(g.key) ?? 0, place: g.kin!.place, known: g.kin!.known, factor: g.kin!.factor! }));
  const marks = changes.map((c) => ({ day: c.day, title: c.title, was: c.was, price: c.price }));
  const brief = overview(view, groups, src.products, src.rivals, now, alike.size);
  // Hamma sotuv kunma-kun o'qilgan bo'lsa, kartadagi son tepadagi chizma bilan bir xil bo'ladi. Taxminiy tushum uning yonida turmaydi.
  if (series.length >= 30 && src.products.every((p) => p.sold30 === null || (p.marketplace === "uzum" && !p.by_hand))) Object.assign(brief, { sold30: series.slice(-30).reduce((s, d) => s + d.sold, 0), income30: null });
  return { series, marks, tops, bare, weak, left30: view.left30, groups, counts: groupCounts(groups), tasks: todo(view, src.advices), overview: brief, week, daily };
}
export type ShopView = ReturnType<typeof shopView>;

/** Bozor jadvalining qatori: bitta raqobatchi, yonida sizning narxingiz. */
export interface RivalRow {
  id: number;
  product: number;
  title: string;
  variant: string | null;
  yours: Som;
  seller: string;
  price: Som;
  was: Som | null;
  changedAt: string | null;
  seenAt: string;
  fresh: boolean;
  inStock: boolean;
  source: RivalSource;
  url: string | null;
  /** Market sahifasida yozilgan talab. Noma'lum bo'lsa null. */
  orders: number | null;
  week: number | null;
  rating: number | null;
}
export function rivalRows(products: Product[], rivals: Rival[], now = new Date(), demand: (r: Rival) => Demand | null = () => null): RivalRow[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return rivals.flatMap((r): RivalRow[] => {
    const p = byId.get(r.product_id);
    if (!p) return [];
    const v = rivalView(r, now.getTime());
    const d = demand(r);
    return [{ orders: d?.orders ?? null, week: d?.week ?? null, rating: d?.rating ?? null, id: r.id, product: p.id, title: p.title, variant: p.variant, yours: p.price, seller: rivalLabel(r), price: r.price, was: r.prev === r.price ? null : r.prev, changedAt: r.changed_at, seenAt: r.seen_at, fresh: v.fresh, inStock: v.in_stock, source: r.source, url: r.url }];
  });
}
