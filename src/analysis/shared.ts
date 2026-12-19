import { breakdown, type CostInputs } from "@/core/calc";
import { isFresh } from "@/core/advice";
import type { Som } from "@/core/money";
import type { Product, Rival } from "@/db/repo";
import { resolveInputs } from "@/server/inputs";
import { rivalShop, sourceOf } from "@/server/rival-shop";
import { asPrice } from "@/server/watch";
import { SOURCES } from "@/sources/registry";
import type { Context, Impact, Result, Row } from "./types";

export const DAY = 86_400_000;
/** Oylik summalar taxminiy: minggacha yaxlitlanadi. */
export const rough = (n: number) => Math.round(n / 1_000) * 1_000;
export const named = (p: Pick<Product, "title" | "variant">) => ({ title: p.title, note: p.variant });
export const inputsOf = (c: Context, p: Product): CostInputs | null => resolveInputs(p, c.user).inputs;

/** Narx o'zgarsa, sotuv ham o'zgarishi mumkin. Pastki chegara: sotuv 30 foiz kamaysa. Yuqorisi: sotuv o'zgarmasa. */
export const KEPT = 0.7;
export function raise(list: { now: Som; then: Som; sold: number | null }[]): Impact | null {
  const known = list.filter((x) => x.sold);
  if (known.length === 0) return null;
  // Zararli tovar narxi keskin ko'tarilsa, sotuv butunlay to'xtashi ham mumkin. Aniq yutuq faqat to'xtagan zarar.
  const sum = (share: (x: { now: Som }) => number) => rough(known.reduce((s, x) => s + (x.then * share(x) - x.now) * x.sold!, 0));
  return { kind: "gain", low: sum((x) => (x.now < 0 ? 0 : KEPT)), high: sum(() => 1) };
}
/** Aniq chegarasi yo'q xavf: eng ko'pi bilan shuncha. */
export const atMost = (kind: "risk" | "cost", high: Som): Impact | null => (high >= 1_000 ? { kind, low: 0, high: rough(high) } : null);

export interface Around { /** Aynan shu tovar emas, o'xshashlari. */ kin?: true; count: number; low: Som; mid: Som; high: Som; cheaper: number; seen: string; from: string[] }
const seen = new WeakMap<Context, Map<number, Around | null>>();
const sourceId = (shop: string) => SOURCES.find((s) => s.name === shop)?.id;
/** Raqobatchi narxi qayerdan kelgan: manbalar ro'yxatidagi raqami. */
export const rivalSource = (r: Pick<Rival, "id" | "url" | "title" | "source" | "seller">) => (r.source === "page" ? "extension" : r.source === "market" ? (sourceOf(r.url) ?? sourceId(rivalShop(r).name) ?? "hand") : "hand");
/**
 * Tovarning bozordagi narxlari: kuzatuvdagi raqobatchilar va do'konlardan topilgan aynan shu tovar.
 * Faqat sotuvda turgani va 72 soat ichida ko'rilgani. Bitta do'kondan bitta, eng arzon narx olinadi.
 */
export function around(c: Context, p: Product): Around | null {
  const memo = seen.get(c) ?? seen.set(c, new Map()).get(c)!;
  if (memo.has(p.id)) return memo.get(p.id)!;
  const now = c.now.getTime();
  const list = [
    ...c.rivals.filter((r) => r.product_id === p.id && r.in_stock === 1 && isFresh(asPrice(r), now)).map((r) => ({ key: rivalShop(r).key, price: r.price, at: r.seen_at, from: rivalSource(r) })),
    ...c.offers(p).filter((o) => o.same && !o.odd && o.inStock && now - Date.parse(o.seen_at) <= 3 * DAY).map((o) => ({ key: o.key ?? o.shop.toLowerCase(), price: o.price, at: o.seen_at, from: o.source ?? sourceId(o.shop) ?? "hand" })),
  ];
  const best = [...Map.groupBy(list, (x) => x.key).values()].map((same) => same.reduce((a, b) => (b.price < a.price ? b : a))).sort((a, b) => a.price - b.price);
  const n = best.length;
  const found = n === 0 ? null : {
    count: n, low: best[0]!.price, high: best[n - 1]!.price,
    mid: n % 2 ? best[(n - 1) / 2]!.price : Math.round((best[n / 2 - 1]!.price + best[n / 2]!.price) / 2),
    cheaper: best.filter((x) => x.price < p.price).length, seen: best.map((x) => x.at).sort().at(-1)!, from: [...new Set(best.map((x) => x.from))],
  };
  memo.set(p.id, found);
  return found;
}
/** Shundan kam o'xshashning o'rtasi bozor narxi deb olinmaydi. */
const ENOUGH_KIN = 4;
/**
 * Aynan shu tovar topilmasa, shu bo'limdagi o'xshashlarining narxi. Brendsiz tovarda boshqa yo'l yo'q, shuning uchun qatorida "o'xshashlari" deb yoziladi.
 * Narxi turlari bo'yicha bir xil chiqadi: bir tovardan bitta, eng arzon turi olinadi.
 */
export function marketOf(c: Context): { p: Product; a: Around; sold: number | null }[] {
  return [...Map.groupBy(c.products, (p) => `${p.shop_id}:${p.external_product}`).values()].flatMap((kinds) => {
    const same = kinds.flatMap((p) => { const a = around(c, p); return a ? [{ p, a, sold: p.sold30 }] : []; });
    if (same.length > 0) return same;
    const p = kinds.reduce((a, b) => (b.price < a.price ? b : a));
    const list = [...(c.kin(p)?.list ?? [])].sort((a, b) => a.price - b.price);
    const n = list.length;
    if (n < ENOUGH_KIN) return [];
    return [{ p, sold: total(kinds.map((k) => k.sold30)), a: { kin: true as const, count: n, low: list[0]!.price, high: list[n - 1]!.price, mid: n % 2 ? list[(n - 1) / 2]!.price : Math.round((list[n / 2 - 1]!.price + list[n / 2]!.price) / 2), cheaper: list.filter((x) => x.price < p.price).length, seen: latest(list.map((x) => x.seen_at))!, from: ["uzum"] } }];
  });
}
/** Bitta tovar turlarining yig'indisi. Birortasi ham ma'lum bo'lmasa null. */
export const total = (list: (number | null | undefined)[]) => { const known = list.filter((n) => n != null); return known.length > 0 ? known.reduce((a, b) => a + b, 0) : null; };
/** Qator izohi: o'xshashlari bilan solishtirilganda qator bitta turni emas, butun tovarni bildiradi. */
export const noteOf = (c: Context, p: Product, kin: boolean | undefined) => (kin ? c.t("an.kin") : p.variant);
const groupIds = new WeakMap<Context, Map<number, string>>();
/** Nechta tovar: bitta tovarning turlari bitta sanaladi, bosh sahifadagi son bilan bir xil. */
export function goods(c: Context, ids: number[]): number {
  const of = groupIds.get(c) ?? groupIds.set(c, new Map(c.view.items.map((i) => [i.id, i.group]))).get(c)!;
  return new Set(ids.map((id) => of.get(id))).size;
}
export const latest = (list: (string | null | undefined)[]) => list.filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
/** O'z ma'lumoti qayerdan: kalit bilan o'qilganmi yoki qo'lda yozilganmi. */
export const ownSources = (c: Context) => [...new Set(c.products.map((p) => (p.marketplace === "uzum" && !p.by_hand ? "uzum-api" : "hand")))];
export const rowOf = (p: Product, tone: Row["tone"], cells: Row["cells"], note = p.variant): Row => ({ id: String(p.id), product: p.id, url: null, title: p.title, note, tone, cells });
export const profitAt = (i: CostInputs | null, price: Som) => (i ? breakdown(i, price).profit : null);
export const none = (c: Context, r: Pick<Result, "id" | "columns" | "headline" | "empty"> & Partial<Result>): Result => ({ impact: null, rows: [], sources: ownSources(c), asOf: null, confidence: "low", assumptions: [], ...r });
