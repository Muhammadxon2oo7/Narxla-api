import { follow, own, seek, want } from "@/collect/run";
import { pageOf, SHOPS } from "@/collect/shops";
import { health, lookedIn, marketDb, offerAt, offerOf, offersFor, recentOffers, type Health, type MarketDb } from "@/collect/store";
import type { NearOffer } from "@/analysis/types";
import { isFarPrice } from "@/core/match";
import { ALIKE, brandOf, likeness, SAME } from "@/core/same";
import type { Som } from "@/core/money";
import type { Db } from "@/db";
import type { Product, Rival } from "@/db/repo";
import type { LivePrices } from "@/demo/build";
import { DEMO_PAGES, DEMO_URLS } from "@/demo/urls";
import { aliasOf, kindOf } from "@/names";
import { WIDE_GOODS, WIDE_KINDS } from "@/names/wide";
import { enabled, shopName } from "@/sources/registry";
import { pageNumber, searchTitle } from "./good";
import { quoteFor, type Quote } from "./ready";
import { errorKind, log } from "./log";
import { inMarket } from "./rival-shop";
import { readLink, recordRival } from "./watch";

/** Do'kon sahifasidan topilgan narx. Ekranda har doim manzili va o'qilgan vaqti bilan turadi. */
export interface OfferView {
  id: number;
  shop: string;
  /** Reestrdagi manba va qaysi sotuvchi ekani. Bitta marketdagi ikki sotuvchi ikki raqobatchi. */
  source?: string;
  key?: string;
  /** Marketda hammaga ko'rinadigan sharhlar soni. */
  reviews?: number | null;
  /** Jami buyurtma, shu hafta olganlar va reyting (47 = 4,7): market sahifasida yozilgani. */
  orders?: number | null;
  week?: number | null;
  rating?: number | null;
  title: string;
  url: string;
  price: Som;
  inStock: boolean;
  seen_at: string;
  /** Nomi bo'yicha ishonch, 0 dan 100 gacha. `same`: aynan shu tovar deb olinadi. */
  score: number;
  same: boolean;
  /** Narxi o'zingiznikidan uch baravardan ko'p farq qiladi: eskirgan yoki xato sahifa bo'lishi mumkin. */
  odd: boolean;
  /** Raqobatchilar ro'yxatida bormi. */
  watched: boolean;
}
export interface OffersView {
  list: OfferView[];
  /** Nechta do'kondan qidirilgan va nechtasi ulangan. */
  looked: number;
  shops: number;
  /** Nom tushunarsiz yozilgan bo'lsa, qaysi aniq nom bilan qidirilgani. */
  alias?: string | null;
}
export { pageNumber, searchTitle };
const openShops = () => SHOPS.filter((s) => enabled(s.id)).length;

/** "AVANGARD, Uzum": ko'p sotuvchili marketda kimniki ekani ham aytiladi. */
const placeOf = (o: { source: string; seller: string | null }) => (o.seller ? inMarket(o.seller) : shopName(o.source));

/** Bozor bazasi ochilmasa ham tovar sahifasi ishlayveradi. */
export function offersOf(p: { title: string; variant: string | null; price: Som } & Partial<Pick<Product, "marketplace" | "external_product" | "by_hand" | "page">>, rivals: Pick<Rival, "url">[], market: () => MarketDb = marketDb, alias: string | null = null): OffersView {
  try {
    const db = market();
    const watched = new Set(rivals.map((r) => r.url));
    const sellers = new Set(rivals.flatMap((r) => (r.url && readLink(r.url)?.product) || []));
    const own = pageNumber(p);
    const title = searchTitle(p);
    const both = new Map([title, ...(alias ? [alias] : [])].flatMap((name) => offersFor(db, name).map((o) => [o.id, { ...o, score: Math.max(likeness(title, o.title), alias ? likeness(alias, o.title) : 0) }] as const)));
    const list = [...both.values()].sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price).filter((o) => enabled(o.source) && (o.product === null || o.product !== own)).flatMap((o): OfferView[] => {
      // Ball saqlanganidan emas, hozirgi qoidadan: qoida tuzatilsa, eski topilmalar ham darrov to'g'rilanadi.
      const score = o.score;
      return score < ALIKE ? [] : [{ id: o.id, shop: placeOf(o), source: o.source, key: (o.seller ?? shopName(o.source)).toLowerCase(), reviews: o.reviews, orders: o.orders, week: o.week, rating: o.rating, title: o.title, url: o.url, price: o.price, inStock: o.inStock, seen_at: o.seen_at, score, same: score >= SAME, odd: isFarPrice(p.price, o.price), watched: watched.has(o.url) || (o.product !== null && sellers.has(o.product)) }];
    });
    // Ishonchlisi oldin: ko'p sotuvchili marketda o'xshashlari aynan shusini ro'yxatdan siqib chiqarmasin.
    // Bitta sotuvchining bitta sahifasidagi ranglar bir qator: narxi boshqa turi alohida qoladi.
    const rows = new Map<string, OfferView>();
    for (const o of list.sort((a, b) => Number(b.same) - Number(a.same))) { const k = o.url.includes("?skuId=") ? `${o.url.split("?")[0]} ${o.price} ${o.same} ${o.inStock}` : o.url; if (!rows.has(k)) rows.set(k, o); }
    return { list: [...rows.values()].slice(0, 24), looked: lookedIn(db, alias ?? title), shops: openShops(), alias };
  } catch (e) {
    log("job_failed", { job: "offers", kind: errorKind(e) });
    return { list: [], looked: 0, shops: openShops() };
  }
}

/** Shu brendlarning do'konlarda turgan tovarlari, oxirgi uch kunda ko'rilgani. */
export function nearOffers(brands: string[], now: Date, market: () => MarketDb = marketDb): NearOffer[] {
  try {
    const want = new Set(brands);
    return recentOffers(market(), new Date(now.getTime() - 3 * 86_400_000).toISOString()).filter((o) => enabled(o.source) && want.has(brandOf(o.title) ?? "")).slice(0, 600);
  } catch (e) {
    log("job_failed", { job: "offers", kind: errorKind(e) });
    return [];
  }
}
export function offerAtId(id: number, db: MarketDb = marketDb()) {
  const r = db.prepare("SELECT url FROM offers WHERE id = ? AND gone_at IS NULL").get(id) as { url: string } | undefined;
  const o = r && offerAt(db, r.url);
  return o && enabled(o.source) ? { ...o, shop: placeOf(o) } : null;
}
/** Berilgan sahifalarning hozirgi narxi va kunma-kun tarixi. Faqat bazada bori qaytadi. */
export function pricesOf(urls: string[], market: () => MarketDb = marketDb): LivePrices {
  try {
    const db = market();
    const days = db.prepare("SELECT day, low, high, last FROM offer_days WHERE offer = ? ORDER BY day");
    return Object.fromEntries(urls.flatMap((url) => {
      const o = offerAt(db, url);
      return o && enabled(o.source) ? [[url, { price: o.price, prev: o.prev, changed_at: o.changed_at, in_stock: o.inStock, seen_at: o.seen_at, orders: o.orders, week: o.week, rating: o.rating, reviews: o.reviews, days: days.all(o.id) as LivePrices[string]["days"] }]] : [];
    }));
  } catch (e) {
    log("job_failed", { job: "offers", kind: errorKind(e) });
    return {};
  }
}
export type Demand = Pick<OfferView, "orders" | "week" | "rating" | "reviews">;
/** Kuzatuvdagi raqobatchi sahifasida yozilgan buyurtma, haftalik xaridor va reyting. */
export function demandOf(market: () => MarketDb = marketDb): (r: Pick<Rival, "url" | "external_product" | "external_sku">) => Demand | null {
  return (r) => {
    try {
      const link = r.url ? readLink(r.url) : null;
      const product = r.external_product ?? link?.product ?? null;
      const o = product !== null ? offerOf(market(), "uzum", product, r.external_sku ?? link?.sku ?? null) : r.url ? offerAt(market(), r.url) : null;
      return o && enabled(o.source) ? { orders: o.orders, week: o.week, rating: o.rating, reviews: o.reviews } : null;
    } catch {
      return null;
    }
  };
}
/** Bosh sahifadagi qidiruv. Baza ochilmasa ham sahifa ochiladi. */
export function quoteOf(title: string, market: () => MarketDb = marketDb): Quote {
  const none: Quote = { n: 0, strict: false, few: true, vague: false, missing: null, from: [], price: null, list: [] };
  if (title.length < 2) return none;
  try {
    return quoteFor(market(), title);
  } catch (e) {
    log("job_failed", { job: "quote", kind: errorKind(e) });
    return none;
  }
}
export function shopsHealth(market: () => MarketDb = marketDb): Health[] {
  try {
    return health(market());
  } catch (e) {
    log("job_failed", { job: "offers", kind: errorKind(e) });
    return [];
  }
}

/** Hamma do'kondagi tovar nomlari, takrorsiz. Kimniki ekani olinmaydi. */
export const titlesOf = (db: Db): string[] => [...new Set((db.prepare("SELECT p.title, p.variant FROM products p JOIN shops s ON s.id = p.shop_id ORDER BY p.id DESC").all() as { title: string; variant: string | null }[]).map(searchTitle))];

/** Qidiriladigan nomlar va havolalar bozor bazasiga o'tadi, topilgan yangi narxlar raqobatchilarga yoziladi. */
export function trade(db: Db, market: MarketDb = marketDb(), now = new Date(), wide = false): number {
  want(market, [...(wide ? WIDE_GOODS : []), ...titlesOf(db).flatMap((t) => [t, aliasOf(db, t) ?? t])], now);
  const rivals = db.prepare("SELECT r.id, r.url, r.seen_at, s.user_id, r.external_product product, r.external_sku sku FROM rivals r JOIN products p ON p.id = r.product_id JOIN shops s ON s.id = p.shop_id WHERE r.url IS NOT NULL").all() as { id: number; url: string; seen_at: string; user_id: number; product: number | null; sku: number | null }[];
  // Namuna do'kondagi sahifalar ham kuzatiladi: ularning haqiqiy narx tarixi shu kundan yig'iladi.
  // Uzum havolasi ikki tilda bir xil sahifa, ro'yxatda esa ruschasi turadi.
  const pages = [...rivals.map((r) => (r.product === null ? r.url : r.url.replace("uzum.uz/uz/", "uzum.uz/ru/"))), ...DEMO_URLS];
  follow(market, pages.flatMap((u) => { const s = SHOPS.find((x) => x.goods.test(u)); return s ? [pageOf(s, u)] : []; }), now);
  // Uzum do'koni ulangan sotuvchining tovarlari: o'z sahifasi va o'xshashlari o'qiladi. Har do'kondan navbat bilan, ko'p sotiladigani oldin. Namuna do'kon oxirida.
  const page = "CASE WHEN p.marketplace <> 'uzum' THEN NULL WHEN s.key_cipher IS NULL THEN p.page ELSE p.external_product END";
  own(market, [...(db.prepare(`SELECT ${page} id, row_number() OVER (PARTITION BY p.shop_id ORDER BY sum(coalesce(p.sold30, 0)) DESC, ${page} DESC) n FROM products p JOIN shops s ON s.id = p.shop_id WHERE p.active = 1 AND ${page} IS NOT NULL GROUP BY p.shop_id, ${page} ORDER BY n, p.shop_id LIMIT 600`).all() as { id: number }[]).map((x) => x.id), ...Object.values(DEMO_PAGES).filter((x) => x !== null)], now);
  // Hamma tovarning o'xshashlari nomidan ham qidiriladi: do'koni ulanmagan odam uchun ham, boshqa do'konlardagisi uchun ham. Oxirgi yozilgani navbatda birinchi.
  const goods = db.prepare(`SELECT p.title, max(${page}) own FROM products p JOIN shops s ON s.id = p.shop_id WHERE p.active = 1 GROUP BY p.title ORDER BY max(p.id) LIMIT 2000`).all() as { title: string; own: number | null }[];
  seek(market, goods.flatMap(({ title, own }) => { const kind = kindOf(db, title); return kind ? [{ title, kind, own }] : []; }).concat(wide ? WIDE_KINDS.filter((k) => !goods.some((g) => g.title === k)).map((k) => ({ title: k, kind: k, own: null, wide: 1 })) : []), now);
  let moved = 0;
  for (const r of rivals) {
    const o = r.product === null ? offerAt(market, r.url) : offerOf(market, "uzum", r.product, r.sku);
    if (!o || !enabled(o.source) || o.seen_at <= r.seen_at) continue;
    // Vaqt o'qilgan paytniki: ekranda narx o'zidan yangiroq ko'rinmasin.
    if (recordRival(db, r.user_id, r.id, { price: o.price, in_stock: o.inStock, source: "market", ...(o.seller && { seller: o.seller }) }, new Date(o.seen_at))) moved++;
  }
  return moved;
}
