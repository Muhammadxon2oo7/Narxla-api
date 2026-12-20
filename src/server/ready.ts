import { alike, modelled, readKind, SAME_AS, seekNear, unlike } from "@/collect/seek";
import { offersOn, type MarketDb, type OfferRow } from "@/collect/store";
import { middle } from "@/core/factors";
import { isFarPrice } from "@/core/match";
import { brandOf, likeness, SAME } from "@/core/same";
import { kindName } from "@/names/kinds";
import { enabled, shopName } from "@/sources/registry";
import { numbered } from "./good";

/** Bazada tayyor turgan narxlar. Yangi yozilgan tovarga javob shu yerdan chiqadi: internetga so'rov ketmaydi. */
interface Page { source: string; page: string; title: string; category: string | null; price: number; orders: number | null; head: string | null }
interface Shelf { at: number; pages: Page[]; heads: Map<string, Page[]>; brands: Map<string, Page[]>; found: Map<string, { page: Page; near: number }[]> }
const KEEP = 10 * 60_000, FRESH = 7 * 86_400_000, MOST = 24;
const shelves = new WeakMap<MarketDb, Shelf>();

function shelf(db: MarketDb, now: Date): Shelf {
  const old = shelves.get(db);
  if (old && Math.abs(now.getTime() - old.at) < KEEP) return old;
  const rows = db.prepare("SELECT source, url, title, category, price, orders FROM offers WHERE gone_at IS NULL AND in_stock = 1 AND seen_at >= ? ORDER BY price").all(new Date(now.getTime() - FRESH).toISOString()) as (Omit<Page, "page" | "head"> & { url: string })[];
  const pages = new Map<string, Page>();
  for (const { url, ...r } of rows) {
    const page = url.split("?skuId=")[0]!;
    if (!enabled(r.source) || pages.has(page)) continue;
    pages.set(page, { ...r, page, head: readKind(kindName(r.title) ?? "").head });
  }
  const made: Shelf = { at: now.getTime(), pages: [...pages.values()], heads: Map.groupBy([...pages.values()].filter((p) => p.head !== null), (p) => p.head!), brands: Map.groupBy([...pages.values()], (p) => brandOf(p.title) ?? ""), found: new Map() };
  shelves.set(db, made);
  return made;
}
/** Shu tovarning o'zi yoki shu turdagilari, yaqini oldin. Modeli aniq tovarda faqat shu modeli. */
function search(db: MarketDb, title: string, kind: string | null, now: Date): { page: Page; near: number }[] {
  const s = shelf(db, now), key = `${title}|${kind}`, known = s.found.get(key);
  if (known) return known;
  const head = readKind(kind ?? "").head, strict = modelled(title);
  const near = strict
    ? (numbered(title) ? (s.brands.get(brandOf(title) ?? "") ?? []) : []).map((page) => ({ page, near: likeness(title, page.title) })).filter((x) => x.near >= SAME)
    : !head ? [] : [...s.heads].filter(([h]) => alike(h, head) || SAME_AS[head]?.includes(h)).flatMap(([, list]) => list).map((page) => ({ page, near: unlike(title, page, true) ? 0 : seekNear(title, kind!, page) })).filter((x) => x.near > 0);
  const list = near.sort((a, b) => b.near - a.near || (b.page.orders ?? 0) - (a.page.orders ?? 0) || a.page.price - b.page.price);
  if (s.found.size < 2_000) s.found.set(key, list);
  return list;
}
/** O'xshash sahifalar hamma turi bilan. */
export const readyFor = (db: MarketDb, title: string, now = new Date(), kind = kindName(title)): { near: number; offers: OfferRow[] }[] =>
  search(db, title, kind, now).slice(0, MOST).map(({ page, near }) => ({ near, offers: offersOn(db, page.source, page.page).sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price) })).filter((x) => x.offers.length > 0);

export interface Quote {
  /** Nechta tovar va qaysi do'konlardan. */
  n: number;
  from: { name: string; n: number }[];
  /** Arzonroq choragi, o'rtasi va qimmatroq choragi. Uchtadan kam bo'lsa null: xulosa chiqarilmaydi. */
  price: { low: number; mid: number; high: number } | null;
  /** Modeli aniq tovar: hammasi aynan shu modeli. */
  strict: boolean;
  list: { title: string; shop: string; price: number; url: string; image: string | null; orders: number | null; seen_at: string }[];
}
const SHOWN = 6;
/** Bosh sahifadagi savol: "shu tovar bozorda necha pul". Hammasi o'qilgan sahifalardan, taxmin yo'q. */
export function quoteFor(db: MarketDb, title: string, now = new Date(), kind = kindName(title)): Quote {
  const all = search(db, title, kind, now), strict = modelled(title);
  const center = middle(all.map((x) => x.page.price)) ?? 0;
  // O'rtasidan uch baravardan ko'p farq qilgani boshqa tovar yoki xato sahifa bo'lishi mumkin.
  const list = all.filter((x) => !isFarPrice(center, x.page.price));
  const prices = list.map((x) => x.page.price).sort((a, b) => a - b);
  const at = (q: number) => prices[Math.round((prices.length - 1) * q)]!;
  const turn = new Map<string, number>();
  // Har do'kondan navbat bilan: bitta do'kon ro'yxatni to'ldirib qo'ymasin.
  const shown = list.map((x) => { const n = (turn.get(x.page.source) ?? 0) + 1; turn.set(x.page.source, n); return { ...x, n }; }).sort((a, b) => a.n - b.n || b.near - a.near).slice(0, SHOWN);
  return {
    n: list.length, strict, price: list.length >= 3 ? { low: at(0.25), mid: Math.round(middle(prices)!), high: at(0.75) } : null,
    from: [...Map.groupBy(list, (x) => x.page.source)].map(([id, l]) => ({ name: shopName(id), n: l.length })).sort((a, b) => b.n - a.n),
    list: shown.flatMap(({ page }) => {
      const o = offersOn(db, page.source, page.page).filter((x) => x.inStock).sort((a, b) => a.price - b.price)[0];
      return o ? [{ title: o.title, shop: shopName(o.source), price: o.price, url: o.source === "uzum" ? o.url.split("?")[0]! : o.url, image: o.image, orders: o.orders, seen_at: o.seen_at }] : [];
    }),
  };
}
