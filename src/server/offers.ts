import { follow, want } from "@/collect/run";
import { SHOPS } from "@/collect/shops";
import { health, lookedIn, marketDb, offerAt, offersFor, recentOffers, type Health, type MarketDb } from "@/collect/store";
import type { NearOffer } from "@/analysis/types";
import { isFarPrice } from "@/core/match";
import { ALIKE, brandOf, likeness, SAME } from "@/core/same";
import type { Som } from "@/core/money";
import type { Db } from "@/db";
import type { Rival } from "@/db/repo";
import { DEMO_URLS } from "@/demo/urls";
import { enabled, shopName } from "@/sources/registry";
import { errorKind, log } from "./log";
import { recordRival } from "./watch";

/** Do'kon sahifasidan topilgan narx. Ekranda har doim manzili va o'qilgan vaqti bilan turadi. */
export interface OfferView {
  id: number;
  shop: string;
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
}
export const searchTitle = (p: { title: string; variant: string | null }) => `${p.title}${p.variant ? ` ${p.variant}` : ""}`.trim().slice(0, 200);
const openShops = () => SHOPS.filter((s) => enabled(s.id)).length;

/** Bozor bazasi ochilmasa ham tovar sahifasi ishlayveradi. */
export function offersOf(p: { title: string; variant: string | null; price: Som }, rivals: Pick<Rival, "url">[], market: () => MarketDb = marketDb): OffersView {
  try {
    const db = market();
    const watched = new Set(rivals.map((r) => r.url));
    const title = searchTitle(p);
    const list = offersFor(db, title).filter((o) => enabled(o.source)).flatMap((o): OfferView[] => {
      // Ball saqlanganidan emas, hozirgi qoidadan: qoida tuzatilsa, eski topilmalar ham darrov to'g'rilanadi.
      const score = likeness(title, o.title);
      return score < ALIKE ? [] : [{ id: o.id, shop: shopName(o.source), title: o.title, url: o.url, price: o.price, inStock: o.inStock, seen_at: o.seen_at, score, same: score >= SAME, odd: isFarPrice(p.price, o.price), watched: watched.has(o.url) }];
    });
    return { list: list.slice(0, 12), looked: lookedIn(db, title), shops: openShops() };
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
  return o && enabled(o.source) ? { ...o, shop: shopName(o.source) } : null;
}
export function shopsHealth(market: () => MarketDb = marketDb): Health[] {
  try {
    return health(market());
  } catch (e) {
    log("job_failed", { job: "offers", kind: errorKind(e) });
    return [];
  }
}

/** Qidiriladigan nomlar va havolalar bozor bazasiga o'tadi, topilgan yangi narxlar raqobatchilarga yoziladi. */
export function trade(db: Db, market: MarketDb = marketDb(), now = new Date()): number {
  want(market, (db.prepare("SELECT p.title, p.variant FROM products p JOIN shops s ON s.id = p.shop_id").all() as { title: string; variant: string | null }[]).map(searchTitle), now);
  const rivals = db.prepare("SELECT r.id, r.url, r.seen_at, s.user_id FROM rivals r JOIN products p ON p.id = r.product_id JOIN shops s ON s.id = p.shop_id WHERE r.url IS NOT NULL AND r.external_product IS NULL").all() as { id: number; url: string; seen_at: string; user_id: number }[];
  // Namuna do'kondagi sahifalar ham kuzatiladi: ularning haqiqiy narx tarixi shu kundan yig'iladi.
  follow(market, [...rivals.map((r) => r.url), ...DEMO_URLS].filter((u) => SHOPS.some((s) => s.goods.test(u))), now);
  let moved = 0;
  for (const r of rivals) {
    const o = offerAt(market, r.url);
    if (!o || !enabled(o.source) || o.seen_at <= r.seen_at) continue;
    // Vaqt o'qilgan paytniki: ekranda narx o'zidan yangiroq ko'rinmasin.
    if (recordRival(db, r.user_id, r.id, { price: o.price, in_stock: o.inStock, source: "market" }, new Date(o.seen_at))) moved++;
  }
  return moved;
}
