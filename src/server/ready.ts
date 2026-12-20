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
interface Page { source: string; page: string; title: string; category: string | null; price: number; orders: number | null; head: string | null; /** Qurilmaning nomi yozilgan, o'zi esa g'ilof, oyna, o'yinchoq yoki ishlatilgani. */ extra: boolean }
interface Shelf { at: number; pages: Page[]; heads: Map<string, Page[]>; brands: Map<string, Page[]>; found: Map<string, { page: Page; near: number }[]> }
const KEEP = 10 * 60_000, EARLY = 7 * 60_000, FRESH = 7 * 86_400_000, MOST = 24;
// Davriy ish va sahifalar alohida yig'iladi: javon ikkalasiga bitta bo'lishi uchun umumiy joyda turadi.
const shelves = ((globalThis as typeof globalThis & { __narxlaJavon?: WeakMap<MarketDb, Shelf> }).__narxlaJavon ??= new WeakMap());

/** Qurilmaning o'zi emas, unga taqiladigani. Nomi "Смартфон Galaxy A16" bo'lsa ham, bo'limi yoki "муляж" so'zi buni bildiradi. */
const DEVICE = /^(?:смартфон|телефон|планшет|ноутбук|телевизор)/, AROUND = /^(?:аксессуары для (?:смартфон|телефон|планшет|ноутбук|телевизор)|чехл|ст[её]кл|защитн|пл[её]нк|запчаст|игруш|детск)/i, DUMMY = /муляж|макет телефона|mulyaj|(?<!\p{L})б\s*[/\\]\s*у(?!\p{L})|подержан|ishlatilgan/iu, CASE = /(?<!(?:\+|(?<!\p{L})[ис])\s*)(?:чехол|чехлы|бампер)(?!\s+в\s+подарок)/iu;
/** Telefon nomi yozilgan qidiruvda telefonning o'zi so'ralgan bo'ladi, uning g'ilofi emas. */
const WORN = /^(?:чех|ст[её]кл|защит|пл[её]нк|бампер|накладк|ремеш|кабел|заряд|зарядн|адаптер|держател|подставк|амбушюр|картридж|сумк|наклейк|пульт|кронштейн|батаре|аккумулятор|блок|диспле)/;

function shelf(db: MarketDb, now: Date, keep = KEEP): Shelf {
  const old = shelves.get(db);
  if (old && Math.abs(now.getTime() - old.at) < keep) return old;
  const rows = db.prepare("SELECT source, url, title, category, price, orders FROM offers WHERE gone_at IS NULL AND in_stock = 1 AND seen_at >= ? ORDER BY price").all(new Date(now.getTime() - FRESH).toISOString()) as (Omit<Page, "page" | "head" | "extra"> & { url: string })[];
  const pages = new Map<string, Page>();
  for (const { url, ...r } of rows) {
    const page = url.split("?skuId=")[0]!;
    if (!enabled(r.source) || pages.has(page)) continue;
    const head = readKind(kindName(r.title) ?? "").head;
    const extra = DUMMY.test(r.title) || ((head === null || DEVICE.test(head)) && (CASE.test(r.title) || AROUND.test((r.category ?? "").split(/[>/›]/).at(-1)!.trim())));
    pages.set(page, { ...r, page, head: extra ? null : head, extra });
  }
  const made: Shelf = { at: now.getTime(), pages: [...pages.values()], heads: Map.groupBy([...pages.values()].filter((p) => p.head !== null), (p) => p.head!), brands: Map.groupBy([...pages.values()], (p) => brandOf(p.title) ?? ""), found: new Map() };
  shelves.set(db, made);
  return made;
}
/** Javon eskirmasidan oldin yangilanadi: sahifani ochgan odam uning yig'ilishini kutmaydi. */
export const warmShelf = (db: MarketDb, now = new Date()): void => void shelf(db, now, EARLY);
/** Shu tovarning o'zi yoki shu turdagilari, yaqini oldin. Modeli aniq tovarda faqat shu modeli. */
function search(db: MarketDb, title: string, kind: string | null, now: Date, strict = modelled(title)): { page: Page; near: number }[] {
  const s = shelf(db, now), key = `${title}|${kind}|${strict}`, known = s.found.get(key);
  if (known) return known;
  const head = readKind(kind ?? "").head;
  const near = strict
    ? (numbered(title) ? (s.brands.get(brandOf(title) ?? "") ?? []) : []).filter((p) => !p.extra).map((page) => ({ page, near: likeness(title, page.title) })).filter((x) => x.near >= SAME)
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
 * So'zma-so'z qidiruv: "JBL Go 4", "Galaxy A16", "Nike". Yozilgan hamma so'z nomida bor sahifalar. Model yozilgan bo'lsa, boshqa modeli va g'ilofi chiqmaydi.
 * Ular har xil turda bo'lsa, eng ko'p uchragan turi olinadi: aralash narxning o'rtasi hech narsani bildirmaydi.
 */
function spoken(db: MarketDb, title: string, model: boolean, now: Date): Page[] {
  // "smartfon Samsung A16", "chexol iPhone 16": turi so'z bilan aytilgan bo'lsa, u so'z nomdan emas, tovar turidan solishtiriladi.
  const all = title.split(/\s+/), typed = all.filter((w) => !numbered(w) && brandOf(w) === null && kindName(w) !== null), type = readKind(kindName(typed[0] ?? "") ?? "").head;
  const left = (type ? all.filter((w) => !typed.includes(w)) : all).join(" "), maker = /galaxy/i.test(left) && numbered(left) ? brandOf(left) : null;
  // "Galaxy" so'zini ko'p do'kon yozmaydi: "Samsung A16". Brendi tekshiriladi, so'zning o'zi emas.
  const said = words(left).filter((w) => !maker || w !== "galaxy");
  if (!type && !said.some((w) => w.length > 2)) return [];
  const hits = shelf(db, now).pages.filter((p) => { const has = new Set(words(p.title)); return said.every((w) => has.has(w)) && (!maker || brandOf(p.title) === maker) && (!type || (p.head !== null && alike(p.head, type))) && (!model || (!p.extra && ![...has].some((w) => TRIM.has(w) && !said.includes(w)))); });
  // "PlayStation 5": geympadi ko'proq uchrasa ham, so'ralgani pristavkaning o'zi.
  const guess = type ?? readKind(kindName(title) ?? "").head, fits = (h: string) => guess !== null && alike(h, guess);
  const kinds = [...Map.groupBy(hits.filter((p) => p.head !== null), (p) => p.head!)].filter(([h]) => type || !model || !WORN.test(h)).sort((a, b) => Number(fits(b[0])) - Number(fits(a[0])) || b[1].length - a[1].length);
  return kinds[0]?.[1] ?? (model ? [] : hits);
}
/** So'zlari alohida, "10.2" bitta so'z: "iPad 10" deb so'ralganda "iPad 10.2" chiqmasin. */
const words = (s: string): string[] => searchLatin(s).match(/\d+(?:[.,]\d+)+|[a-z\d]+/g) ?? [];
/** Qurilma emas, unga taqiladigani so'ralgan: "chexol iPhone 16". */
const wornIn = (title: string) => title.split(/\s+/).some((w) => WORN.test(readKind(kindName(w) ?? "").head ?? ""));
/** Modeli yozilgan qidiruv: o'xshashlik bo'yicha topilgani va so'zma-so'z mos kelgani birga. Xotirasi yozilmagan bo'lsa, hamma xotirasi chiqadi. */
function exact(db: MarketDb, title: string, near: { page: Page; near: number }[], now: Date): { page: Page; near: number }[] {
  const said = spoken(db, title, true, now), head = said[0]?.head;
  // Turi aniq bo'lsa, boshqa turdagisi ("защита камеры Samsung A16") shu modelning narxi emas.
  const own = near.filter((x) => (head ? x.page.head === null ? false : alike(x.page.head, head) : !WORN.test(x.page.head ?? "")));
  // "iPad 10" va "iPad 10.2" ikki xil model.
  const other = (p: Page) => { const has = words(p.title); return words(title).some((w) => /^\d+$/.test(w) && !has.includes(w) && has.some((x) => x.startsWith(`${w}.`))); };
  const seen = new Set(own.map((x) => x.page.page));
  return [...own.filter((x) => !other(x.page)), ...said.filter((p) => !seen.has(p.page)).map((page) => ({ page, near: ALIKE }))];
}
/** Bosh sahifadagi savol: "shu tovar bozorda necha pul". Hammasi o'qilgan sahifalardan, taxmin yo'q. */
export function quoteFor(db: MarketDb, asked: string, now = new Date()): Quote {
  const whole = SAID.reduce((s, [a, b]) => s.replace(a, b), asked), maker = brandOf(whole);
  // "Sony quloqchin": modeli aytilmagan, shu brendning hamma quloqchini so'ralyapti. Avval turi, keyin brendi bo'yicha olinadi.
  const bare = maker && !numbered(whole) ? whole.split(/\s+/).filter((w) => brandOf(w) !== maker).join(" ") : whole;
  const own = bare !== whole && kindName(bare) !== null, title = own ? bare : whole, kind = kindName(title);
  // "smartfon" yoki "telefon Samsung": modeli yozilmagan, butun turi so'ralyapti.
  const worn = numbered(title) && wornIn(title), strict = !worn && numbered(title) && (modelled(title) || (!kind && maker !== null));
  const loose = () => spoken(db, title, worn, now).map((page) => ({ page, near: ALIKE }));
  const near = worn ? loose() : search(db, title, kind, now, strict), found = strict ? exact(db, title, near, now) : near.length > 0 ? near : loose();
  const names = strict || worn || !kind ? [] : [...(own ? whole.split(/\s+/).filter((w) => brandOf(w) === maker) : []), ...namesIn(title, kind)];
  const named = names.length === 0 ? [] : found.filter((x) => { const s = ` ${searchLatin(x.page.title)} `; return names.every((w) => s.includes(searchLatin(w))); });
  const all = named.length > 0 ? named : found;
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
