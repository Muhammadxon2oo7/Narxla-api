import { alike, modelled, readKind, SAME_AS, seekNear, unlike } from "@/collect/seek";
import { offersOn, type MarketDb, type OfferRow } from "@/collect/store";
import { middle } from "@/core/factors";
import { isFarPrice } from "@/core/match";
import { ALIKE, brandOf, likeness, SAME } from "@/core/same";
import { searchLatin } from "@/i18n/script";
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

/** Tovarning o'zini bildirmaydigan so'zlar (sifati, rangi): brend deb qidirilmaydi. */
const IDLE = new Set(["yangi", "arzon", "original", "originalniy", "sifatli", "katta", "kichik", "uchun", "narxi", "narx", "bilan", "novyy", "novyye", "deshevyy", "dlya", "tsena", "qora", "kulrang", "yashil", "qizil", "sariq", "pushti", "jigarrang", "chernyy", "chernaya", "chernye", "belyy", "belaya", "belye", "krasnyy", "krasnaya", "siniy", "sinyaya", "zelenyy", "seryy", "rozovyy"]);
/** "Nike krossovka": olib tashlansa ham tovar turi o'zgarmaydigan so'z brend yoki nom. */
function namesIn(title: string, kind: string): string[] {
  const list = title.split(/[^\p{L}\p{N}\u02BB\u02BC'’‘-]+/u).filter((w) => w.length > 2 && /^\p{L}+$/u.test(w));
  return list.length < 2 ? [] : list.filter((w) => !IDLE.has(searchLatin(w)) && kindName(w) === null && (brandOf(w) !== null || kindName(list.filter((x) => x !== w).join(" ")) === kind));
}

export interface Quote {
  /** Nechta tovar va qaysi do'konlardan. */
  n: number;
  from: { name: string; n: number }[];
  /** Arzonroq choragi, o'rtasi va qimmatroq choragi. Uchtadan kam bo'lsa null: xulosa chiqarilmaydi. */
  price: { low: number; mid: number; high: number } | null;
  /** To'rttagacha topilsa, chorak emas, eng arzoni va eng qimmati yoziladi. */
  few: boolean;
  /** Yozilgan brend bazada yo'q: shu turdagi boshqa tovarlar ko'rsatilayotgani ochiq aytiladi. */
  missing: string | null;
  /** Faqat brendi yozilgan: turi ham so'raladi. */
  vague: boolean;
  /** Modeli aniq tovar: hammasi aynan shu modeli. */
  strict: boolean;
  list: { title: string; shop: string; price: number; url: string; image: string | null; orders: number | null; seen_at: string }[];
}
const SHOWN = 6;
/** Odam og'zaki aytganidek yozadi: do'kon sahifasidagi yozilishiga keltiriladi. */
const SAID: [RegExp, string][] = [[/(?<![\p{L}])(?:ayfon|aifon|ayphone|айфон)(?![\p{L}])/giu, "iPhone"], [/(?<![\p{L}])(?:airpods|eyrpods|aerpods|аирподс|эйрподс)(?![\p{L}])/giu, "AirPods"], [/(?<![\p{L}])(?:xiomi|ksiaomi|сяоми|ксиаоми|ксиоми)(?![\p{L}])/giu, "Xiaomi"], [/(?<![\p{L}])(?:galaksi|галакси)(?![\p{L}])/giu, "Galaxy"], [/(?<![\p{L}])(?:плейстейшн|pleysteyshn)(?![\p{L}])/giu, "PlayStation"], [/(?<![\p{L}])(?:telefon|телефон)(?![\p{L}])/giu, "smartfon"]];
/** "iPhone 16" deb so'ralganda "16 Pro" boshqa model, "16 128GB" esa shu. */
const TRIM = new Set(["pro", "max", "plus", "ultra", "mini", "lite", "fe", "air", "se", "play", "active"]);
/**
 * Turi aytilmagan qidiruv: "JBL Go 4", "Nike". Brendi va modeli bo'lsa, faqat shu model. Bo'lmasa, yozilgan hamma so'z nomida bor sahifalar.
 * Ular har xil turda bo'lsa (tovarning o'zi va g'ilofi), eng ko'p uchragan turi olinadi: aralash narxning o'rtasi hech narsani bildirmaydi.
 */
function spoken(db: MarketDb, title: string, now: Date): { strict: boolean; list: { page: Page; near: number }[] } {
  const s = shelf(db, now), brand = brandOf(title), model = brand !== null && numbered(title);
  const same = model ? (s.brands.get(brand) ?? []).map((page) => ({ page, near: likeness(title, page.title) })).filter((x) => x.near >= SAME) : [];
  if (same.length > 0) return { strict: true, list: same };
  const said: string[] = searchLatin(title).match(/[a-z\d]+/g) ?? [];
  if (said.length === 0 || !said.some((w) => w.length > 2)) return { strict: false, list: [] };
  const hits = s.pages.filter((p) => { const has = new Set(searchLatin(p.title).match(/[a-z\d]+/g) ?? []); return said.every((w) => has.has(w)) && (!model || ![...has].some((w) => TRIM.has(w) && !said.includes(w))); });
  const most = [...Map.groupBy(hits.filter((p) => p.head !== null), (p) => p.head!).values()].sort((a, b) => b.length - a.length)[0] ?? hits;
  return { strict: model, list: most.map((page) => ({ page, near: ALIKE })) };
}
/** Bosh sahifadagi savol: "shu tovar bozorda necha pul". Hammasi o'qilgan sahifalardan, taxmin yo'q. */
export function quoteFor(db: MarketDb, asked: string, now = new Date()): Quote {
  const whole = SAID.reduce((s, [a, b]) => s.replace(a, b), asked), maker = brandOf(whole);
  // "Sony quloqchin": modeli aytilmagan, shu brendning hamma quloqchini so'ralyapti. Avval turi, keyin brendi bo'yicha olinadi.
  const bare = maker && !numbered(whole) ? whole.split(/\s+/).filter((w) => brandOf(w) !== maker).join(" ") : whole;
  const own = bare !== whole && kindName(bare) !== null, title = own ? bare : whole, kind = kindName(title);
  const found = search(db, title, kind, now), other = found.length === 0 && (!kind || modelled(title)) ? spoken(db, title, now) : null;
  const strict = other?.strict ?? modelled(title);
  const names = strict || !kind ? [] : [...(own ? whole.split(/\s+/).filter((w) => brandOf(w) === maker) : []), ...namesIn(title, kind)];
  const named = names.length === 0 ? [] : found.filter((x) => { const s = ` ${searchLatin(x.page.title)} `; return names.every((w) => s.includes(searchLatin(w))); });
  const all = other?.list ?? (named.length > 0 ? named : found);
  const center = middle(all.map((x) => x.page.price)) ?? 0;
  // Bitta modelda o'rtasidan uch baravardan ko'p farq qilgani boshqa tovar yoki xato sahifa. Butun turda esa arzoni ham, qimmati ham haqiqiy: hech biri tashlanmaydi.
  const list = strict ? all.filter((x) => !isFarPrice(center, x.page.price)) : [...all];
  const prices = list.map((x) => x.page.price).sort((a, b) => a - b);
  // Bitta so'zning o'zi brend bo'lsa, narx aytilmaydi: choynagi ham, telefoni ham shu brenddan.
  const vague = !kind && list.length > 0 && !/\S\s+\S/.test(title.trim());
  const few = prices.length < 5;
  const at = (q: number) => prices[Math.round((prices.length - 1) * q)]!;
  // Bir xil yaqinlari ichidan o'rtadagi narxga yaqini: ro'yxat aytilgan songa mos ko'rinsin.
  list.sort((a, b) => b.near - a.near || Math.abs(a.page.price - center) - Math.abs(b.page.price - center));
  const turn = new Map<string, number>();
  // Har do'kondan navbat bilan: bitta do'kon ro'yxatni to'ldirib qo'ymasin.
  const shown = list.map((x) => { const n = (turn.get(x.page.source) ?? 0) + 1; turn.set(x.page.source, n); return { ...x, n }; }).sort((a, b) => a.n - b.n || b.near - a.near || Math.abs(a.page.price - center) - Math.abs(b.page.price - center)).slice(0, SHOWN);
  return {
    n: list.length, strict, vague, few, missing: names.length > 0 && named.length === 0 && list.length > 0 ? names.join(" ") : null, price: list.length >= 3 && !vague ? { low: few ? prices[0]! : at(0.25), mid: Math.round(middle(prices)!), high: few ? prices.at(-1)! : at(0.75) } : null,
    from: [...Map.groupBy(list, (x) => x.page.source)].map(([id, l]) => ({ name: shopName(id), n: l.length })).sort((a, b) => b.n - a.n),
    list: shown.flatMap(({ page }) => {
      const o = offersOn(db, page.source, page.page).filter((x) => x.inStock).sort((a, b) => a.price - b.price)[0];
      return o ? [{ title: o.title, shop: shopName(o.source), price: o.price, url: o.source === "uzum" ? o.url.split("?")[0]! : o.url, image: o.image, orders: o.orders, seen_at: o.seen_at }] : [];
    }),
  };
}
