import { advisedPrice, cheapest } from "@/core/advice";
import type { Market } from "@/core/market";
import type { Alert, PriceChange, PriceDay, Product, Rival, SalesDay, User } from "@/db/repo";
import { goodInScript, inScript } from "@/i18n";
import { board, oldPriceOf } from "@/server/board";
import { kinFrom, type DemoKin } from "@/server/kin";
import { adviceFor, adviceMap, asPrice } from "@/server/watch";
import { shopName } from "@/sources/registry";
import { tashkentDay } from "@/tariffs";

export const DEMO_USER: User = {
  id: 0, telegram_id: null, lang: "uz", tax_regime: "yatt", ads: 500, returns: 500, payout: "biweekly", margin: 2_000, notify: 1, name: null, digest: 0, step: 100, quiet_from: 23, quiet_to: 8,
};

export interface Seed {
  title: string;
  ru: string;
  /** Rangi turlicha do'konlar solishtirilgan bo'lsa, yozilmaydi: rang narxni o'zgartirmagan tovarlar tanlangan. */
  variant?: string;
  variantRu?: string;
  category: number;
  litres: number | null;
  price: number;
  cost: number | null;
  sold: number;
  stock: number;
  old?: number;
  /** Narx tarixi: [necha kun oldingacha, narx], eskisidan yangisiga. */
  path: [number, number][];
  /** Kunlik sotuv har narxda: `path` bilan bir xil tartibda. */
  pace: number[];
  /** Bir tovarning turlari shu raqam bilan birlashadi. */
  group?: number;
  /** Uzum aksiyasi: taklif qilingan narx yoki null, agar tovar allaqachon qatnashayotgan bo'lsa. */
  promo?: number;
  /** Kabinetda qadoq o'lchami yozilmagan. */
  noSize?: true;
  /** Ikkinchi do'kon: tarifini egasi o'zi yozgan. */
  table?: true;
  /** Raqobatchi narxi ham tarix bilan: [necha kun oldin, narx]. `hours`: oxirgi ko'rilgani. */
  rivals?: { seller: string; path: [number, number][]; hours: number }[];
  /** Shu tovarning Uzumdagi sahifasi: rasmi va o'xshashlari shundan. */
  page?: number | null;
  /** Ochiq do'kon sahifasida ko'rilgan haqiqiy narx: bitta o'qish, shuning uchun tarixi yo'q. */
  offers?: { source: string; seller?: string; url: string; title: string; price: number; seen_at: string }[];
}

const pick = (l: LivePrice) => ({ price: l.price, prev: l.prev, changed_at: l.changed_at, in_stock: l.in_stock ? 1 : 0, seen_at: l.seen_at });
const dayBack = (now: Date, n: number) => tashkentDay(new Date(now.getTime() - n * 86_400_000));

/** Bazada kuzatilayotgan sahifaning hozirgi narxi va kunma-kun tarixi. */
export interface LivePrice { price: number; prev: number | null; changed_at: string | null; in_stock: boolean; seen_at: string; orders?: number | null; week?: number | null; rating?: number | null; reviews?: number | null; days: { day: string; low: number; high: number; last: number }[] }
export type LivePrices = Record<string, LivePrice>;

/** Tovarlar ro'yxatidan butun do'kon: narx tarixi, kunlik sotuv, raqobatchilar va tavsiyalar. Bazaga yozilmaydi. */
export function shopOf(seeds: Seed[], table: { marketplace: Market; commission: number; delivery: number }, now: Date, lang: User["lang"] = "uz", { live = {}, kin: alike = {}, grow = false }: { live?: LivePrices; kin?: DemoKin; /** Savdo oyma-oy o'sib borayotgan do'kon. */ grow?: boolean } = {}) {
  const at = new Date(now.getTime() - 48 * 60_000).toISOString();
  const products: Product[] = seeds.map((s, i) => ({
    id: i + 1, shop_id: s.table ? 1 : 0, marketplace: s.table ? table.marketplace : "uzum", external_product: 900_000 + (s.group ?? i + 1), external_sku: 910_001 + i, code: null,
    title: lang === "ru" ? s.ru : goodInScript(lang, s.title), variant: lang === "ru" ? (s.variantRu ?? null) : s.variant ? goodInScript(lang, s.variant) : null,
    category_name: null, category_id: s.table ? null : s.category, litres: s.litres, price: s.price, stock: s.stock,
    uzum_litres: s.noSize ? 0 : null, own_commission: null, own_logistics: null,
    shop_commission: s.table ? table.commission : null, shop_delivery: s.table ? table.delivery : null,
    promo_price: s.promo ?? null, promo_name: null, promo_until: s.promo ? new Date(now.getTime() + 12 * 86_400_000).toISOString() : null, promo_in: 0,
    uzum_cost: null, uzum_commission: null, fact_commission: null, fact_logistics: null, fact_returns: null,
    sold30: s.sold, old_price: s.old ?? null, discount_start: null, state: null, active: 1, muted: 0, rule: "cheaper", seen_at: at,
    cost: s.cost, cost_at: s.cost === null ? null : at,
  }));
  const daily = (path: [number, number][]) =>
    Array.from({ length: 60 }, (_, k): PriceDay => {
      const price = path.filter(([from]) => from >= 59 - k).at(-1)![1];
      return { day: dayBack(now, 59 - k), low: price, high: price, last: price };
    });
  const histories = new Map(seeds.map((s, i) => [i + 1, daily(s.path)]));
  const rivalDays = new Map(seeds.flatMap((s, i) => [
    ...(s.rivals ?? []).map((r, n) => [(i + 1) * 10 + n, daily(r.path)] as const),
    ...(s.offers ?? []).map((o, n) => [(i + 1) * 10 + n, live[o.url]?.days ?? ([{ day: tashkentDay(new Date(o.seen_at)), low: o.price, high: o.price, last: o.price }] as PriceDay[])] as const),
  ]));
  const rivals = seeds.flatMap((s, i) => [
    ...(s.offers ?? []).map((o, n): Rival => ({ id: (i + 1) * 10 + n, product_id: i + 1, external_product: null, external_sku: null, url: o.url, title: o.title, seller: o.seller ?? shopName(o.source), price: o.price, prev: null, changed_at: null, in_stock: 1, source: "market", seen_at: o.seen_at, ...(live[o.url] && pick(live[o.url]!)) })),
    ...(s.rivals ?? []).map((r, n): Rival => {
      const seen = new Date(now.getTime() - r.hours * 3_600_000).toISOString();
      const [from, price] = r.path.at(-1)!;
      const prev = r.path.at(-2)?.[1] ?? null;
      return { id: (i + 1) * 10 + n, product_id: i + 1, external_product: null, external_sku: null, url: null, title: products[i]!.title, seller: inScript(lang, r.seller), price, prev, changed_at: prev === null ? null : from === 0 ? seen : new Date(now.getTime() - from * 86_400_000).toISOString(), in_stock: 1, source: "page", seen_at: seen };
    }),
  ]);
  const changes = seeds.flatMap((s, i) =>
    s.path.slice(1).map(([from, price], n): PriceChange => ({ id: (i + 1) * 10 + n, product_id: i + 1, was: s.path[n]![1], price, advised: null, day: dayBack(now, from), at: new Date(now.getTime() - from * 86_400_000).toISOString() })),
  ).sort((a, b) => (a.day < b.day ? 1 : -1));
  // Kunlik sotuv o'rtachadan tekis chiqariladi: tasodif yo'q, har ochilganda bir xil.
  const sales = seeds.flatMap((s, i) => {
    if (s.table) return [];
    let carry = (i * 0.37) % 1;
    return Array.from({ length: 59 }, (_, k): SalesDay => {
      const back = 59 - k;
      const at = s.path.findLastIndex(([from]) => from >= back);
      const weekday = [0.8, 0.9, 1, 1, 1.1, 1.3, 0.9][(k + i) % 7]!;
      carry += s.pace[at]! * weekday * (grow ? 0.7 + (0.6 * k) / 59 : 1);
      const sold = Math.floor(carry);
      carry -= sold;
      return { product_id: i + 1, day: dayBack(now, back), sold, price: s.path[at]![1] };
    }).filter((d) => d.sold > 0);
  });
  // O'sayotgan do'konda 30 kunlik son kunlik sotuvning o'zidan sanaladi: ikki joyda ikki xil raqam chiqmaydi.
  if (grow) for (const p of products) if (p.marketplace === "uzum") p.sold30 = sales.reduce((n, d) => (d.product_id === p.id && d.day >= dayBack(now, 30) ? n + d.sold : n), 0);
  const read = Array.from({ length: 59 }, (_, k) => ({ shop_id: 0, day: dayBack(now, 59 - k) }));
  const user = { ...DEMO_USER, lang };
  const pages = new Map(seeds.flatMap((s, i) => (s.offers ?? []).map((o, n) => [(i + 1) * 10 + n, live[o.url] ?? null] as const)));
  /** Raqobatchi sahifasida yozilgan haqiqiy buyurtma soni. Hali o'qilmagan bo'lsa null. */
  const demand = (r: Pick<Rival, "id">) => pages.get(r.id) ?? null;
  if (grow) for (const p of products) if (p.marketplace === "uzum") p.sold_all = sales.reduce((n, d) => (d.product_id === p.id ? n + d.sold : n), 0);
  // O'xshash tovarlar haqiqiy, namunaning o'z sonlari savdosidan chiqadi: shuncha sotgan tovarda shuncha sharh bo'ladi.
  const kins = new Map(seeds.flatMap((s, i) => {
    const p = products[i]!, got = s.page ? alike[s.page] : undefined;
    if (!got || got.list.length === 0) return [];
    const orders = p.sold_all ?? p.sold30 ?? 0, recent = dayBack(now, 7);
    const week = sales.reduce((n, d) => (d.product_id === p.id && d.day >= recent ? n + d.sold : n), 0);
    const own = { price: p.price, orders, week: week || null, reviews: Math.round(orders / 6), rating: 44 + (i % 5), photos: 3 + (i % 4), kinds: 1, out: 0, image: got.image, url: "", seen_at: at, category: got.category };
    return [[p.id, kinFrom(own, got.list, p.title)] as const];
  }));
  const kin = (p: Pick<Product, "id">) => kins.get(p.id) ?? null;
  return { user, demand, kin, advices: adviceMap(user, products, rivals, changes, now, kin), products, history: (id: number) => histories.get(id) ?? [], rivalDays: (id: number) => rivalDays.get(id) ?? [], rivals, changes, sales, read, syncedAt: at };
}

/** Xabarlar do'konning o'z hisobidan chiqadi, alohida yozilmaydi. */
export function alertsOf(shop: ReturnType<typeof shopOf>, now: Date): Alert[] {
  const byId = new Map(shop.products.map((p) => [p.id, p]));
  const out: Alert[] = [];
  for (const i of board(shop.user, shop.products, shop.history).items) {
    const p = byId.get(i.id)!;
    const add = (kind: Alert["kind"], v: Partial<Alert>) =>
      out.push({ id: out.length + 1, user_id: 0, product_id: p.id, shop_id: 0, kind, price: p.price, floor: null, profit: null, lowest: null, was: null, rival: null, advice: null, created_at: shop.syncedAt, sent_at: null, seen_at: null, title: p.title, variant: p.variant, ...v });
    if (i.state === "loss" || i.state === "attention") add(i.state, { floor: i.floor, profit: i.result!.profit });
    const mine = shop.rivals.filter((r) => r.product_id === p.id);
    const r = mine.find((x) => x.id === cheapest(mine.map(asPrice), now.getTime())?.id);
    if (r?.prev && r.changed_at && now.getTime() - Date.parse(r.changed_at) < 3 * 86_400_000 && r.prev > r.price && r.price < p.price) {
      const a = adviceFor(shop.user, p, mine, shop.changes.filter((c) => c.product_id === p.id), now, shop.advices.get(p.id)?.worth ?? null);
      add(a.kind === "below_floor" ? "rival_floor" : "rival", { was: r.prev, rival: r.price, advice: advisedPrice(a), profit: a.kind === "move" ? a.profit : null, floor: a.kind === "below_floor" ? a.price : null, created_at: r.changed_at });
    }
    if (i.oldPrice === "too_high") add("old_price", { price: p.old_price, lowest: oldPriceOf(p, shop.history(p.id)).lowest });
  }
  return out;
}
