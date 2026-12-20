import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import type { Offer } from "./page";

/**
 * Bozor bazasi: alohida fayl. Unda foydalanuvchi, kalit va do'kon ma'lumoti yo'q,
 * shuning uchun yig'uvchi jarayon asosiy bazani ocha olmasa ham ishlaydi.
 */
export type MarketDb = Database.Database;

const MIGRATIONS = [
  /* sql */ `
  -- Har manbaning holati: oxirgi marta qachon o'qilgani, nega to'xtagani.
  CREATE TABLE sources (
    id TEXT PRIMARY KEY,
    listed_at TEXT,
    read_at TEXT,
    failed INTEGER NOT NULL DEFAULT 0,
    stopped_at TEXT,
    stop TEXT,
    detail TEXT
  ) STRICT;

  -- Sayt xaritasidagi tovar manzillari. Nomi manzilning o'zidan olinadi, sahifa hali ochilmagan.
  CREATE TABLE pages (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    words TEXT NOT NULL,
    changed TEXT,
    listed_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX pages_source ON pages (source, listed_at);
  CREATE VIRTUAL TABLE page_words USING fts5(words, content='pages', content_rowid='id', tokenize='unicode61');
  CREATE TRIGGER pages_in AFTER INSERT ON pages BEGIN INSERT INTO page_words(rowid, words) VALUES (new.id, new.words); END;
  CREATE TRIGGER pages_out AFTER DELETE ON pages BEGIN INSERT INTO page_words(page_words, rowid, words) VALUES ('delete', old.id, old.words); END;

  CREATE TABLE offers (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    brand TEXT,
    code TEXT,
    category TEXT,
    price INTEGER NOT NULL CHECK (price > 0),
    old INTEGER,
    in_stock INTEGER NOT NULL,
    method TEXT NOT NULL,
    seen_at TEXT NOT NULL,
    changed_at TEXT,
    prev INTEGER,
    tag TEXT,
    modified TEXT,
    gone_at TEXT
  ) STRICT;
  CREATE TABLE offer_days (
    offer INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    low INTEGER NOT NULL,
    high INTEGER NOT NULL,
    last INTEGER NOT NULL,
    PRIMARY KEY (offer, day)
  ) STRICT, WITHOUT ROWID;

  -- Qaysi tovar qidirilyapti. Faqat nomi: kim so'ragani yozilmaydi.
  CREATE TABLE wants (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL UNIQUE,
    asked_at TEXT NOT NULL,
    looked_at TEXT
  ) STRICT;
  CREATE TABLE matches (
    want INTEGER NOT NULL REFERENCES wants(id) ON DELETE CASCADE,
    offer INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
    score INTEGER NOT NULL,
    PRIMARY KEY (want, offer)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX matches_offer ON matches (offer);

  -- Kunlik o'lchov: nechta so'rov ketdi, nechtasi o'qildi, nechtasi o'zgarmagan, nechtasi xato.
  CREATE TABLE runs (
    source TEXT NOT NULL,
    day TEXT NOT NULL,
    asked INTEGER NOT NULL DEFAULT 0,
    read INTEGER NOT NULL DEFAULT 0,
    same INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    proved INTEGER NOT NULL DEFAULT 0,
    ms INTEGER NOT NULL DEFAULT 0,
    bytes INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (source, day)
  ) STRICT, WITHOUT ROWID;
  `,
  /* sql */ `
  -- Har do'konda tovar oxirgi marta qachon qidirilgan: navbat aylanib tursin, bir tovar har safar so'ralmasin.
  CREATE TABLE looks (
    want INTEGER NOT NULL REFERENCES wants(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (want, source)
  ) STRICT, WITHOUT ROWID;
  -- Sotuvchi o'zi bergan havolalar: qidirilmaydi, to'g'ridan-to'g'ri o'qiladi. Kim bergani yozilmaydi.
  CREATE TABLE links (url TEXT PRIMARY KEY, asked_at TEXT NOT NULL) STRICT, WITHOUT ROWID;
  ALTER TABLE wants DROP COLUMN looked_at;
  `,
  /* sql */ `
  -- Havola oxirgi marta qachon ochilgan: yo'q sahifa har navbatda qayta so'ralmasin.
  ALTER TABLE links ADD COLUMN tried_at TEXT;
  `,
  /* sql */ `
  -- Oldin o'qilgan sahifa oxirgi marta qachon ochilmagan. Bunday sahifa navbat oxiriga o'tadi.
  ALTER TABLE offers ADD COLUMN failed_at TEXT;
  `,
  /* sql */ `
  -- Ko'p sotuvchili sayt: kimniki, marketdagi raqami va sharhlar soni.
  ALTER TABLE offers ADD COLUMN seller TEXT;
  ALTER TABLE offers ADD COLUMN reviews INTEGER;
  ALTER TABLE offers ADD COLUMN product INTEGER;
  ALTER TABLE offers ADD COLUMN sku INTEGER;
  CREATE INDEX offers_product ON offers (source, product);
  -- Boshqa kompyuterda yig'ilgan bo'lsa, u yerdagi ro'yxat hajmi.
  ALTER TABLE sources ADD COLUMN listed INTEGER;
  `,
  /* sql */ `
  -- Sahifada hammaga ko'rinadigan talab: jami buyurtma (10 dan keyin quyi chegara), shu hafta olganlar, reyting (47 = 4,7).
  ALTER TABLE offers ADD COLUMN orders INTEGER;
  ALTER TABLE offers ADD COLUMN week INTEGER;
  ALTER TABLE offers ADD COLUMN rating INTEGER;
  -- Shularning kunma-kun izi: buyurtma qanday o'sayotgani shundan ko'rinadi.
  ALTER TABLE offer_days ADD COLUMN orders INTEGER;
  ALTER TABLE offer_days ADD COLUMN week INTEGER;
  ALTER TABLE offer_days ADD COLUMN reviews INTEGER;
  `,
  /* sql */ `
  -- Sahifadagi rasmlar soni: rasmning o'zi olinmaydi.
  ALTER TABLE offers ADD COLUMN photos INTEGER;
  -- Sotuvchi tovarining marketdagi raqami: o'z sahifasi va unga o'xshashlar o'qiladi. Kimniki ekani yozilmaydi.
  CREATE TABLE owns (
    product INTEGER PRIMARY KEY,
    rank INTEGER NOT NULL,
    asked_at TEXT NOT NULL,
    looked_at TEXT
  ) STRICT;
  -- O'xshash tovarlar. near 0: ochib ko'rilgan, lekin boshqa narsa ekan, qayta ochilmaydi.
  CREATE TABLE peers (
    own INTEGER NOT NULL REFERENCES owns(product) ON DELETE CASCADE,
    product INTEGER NOT NULL,
    near INTEGER NOT NULL,
    PRIMARY KEY (own, product)
  ) STRICT, WITHOUT ROWID;
  `,
  /* sql */ `
  -- Birinchi rasmining marketdagi manzili: ikki tovar ko'z bilan solishtiriladi. Faylning o'zi ko'chirilmaydi.
  ALTER TABLE offers ADD COLUMN image TEXT;
  `,
  /* sql */ `
  -- O'xshashlari nomidan qidiriladigan tovar: yozilgan nomi va tovar turi ruscha. own: marketdagi sahifasi ma'lum bo'lsa, raqami. Kimniki ekani yozilmaydi.
  CREATE TABLE seeks (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    own INTEGER,
    asked_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE seek_looks (
    seek INTEGER NOT NULL REFERENCES seeks(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (seek, source)
  ) STRICT, WITHOUT ROWID;
  -- Topilgan sahifalar. near 0: ochib ko'rilgan, lekin boshqa narsa ekan, qayta ochilmaydi.
  CREATE TABLE seek_pages (
    seek INTEGER NOT NULL REFERENCES seeks(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    page TEXT NOT NULL,
    near INTEGER NOT NULL,
    PRIMARY KEY (seek, page)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX seek_pages_page ON seek_pages (page);
  `,
  /* sql */ `
  -- Ochilgan, lekin narxi yo'q sahifalar: bir hafta qayta so'ralmaydi.
  CREATE TABLE odd (
    url TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    why TEXT NOT NULL,
    at TEXT NOT NULL
  ) STRICT, WITHOUT ROWID;
  -- wide 1: hali hech kim so'ramagan ommabop tovar. Sotuvchilarniki doim oldin turadi.
  ALTER TABLE seeks ADD COLUMN wide INTEGER NOT NULL DEFAULT 0;
  `,
];

export function openMarket(file: string): MarketDb {
  if (file !== ":memory:") mkdirSync(dirname(resolve(file)), { recursive: true, mode: 0o700 });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  const version = db.pragma("user_version", { simple: true }) as number;
  if (version > MIGRATIONS.length) throw new Error("Bozor bazasi bu dasturdan yangiroq versiyada");
  // Ilova ham, yig'uvchi ham shu faylni ochadi: ikkalasi birga ishga tushsa, jadvalni bittasi quradi.
  for (let v = version; v < MIGRATIONS.length; v++) db.transaction(() => {
    if (db.pragma("user_version", { simple: true }) !== v) return;
    db.exec(MIGRATIONS[v]!);
    db.pragma(`user_version = ${v + 1}`);
  }).immediate();
  return db;
}
const holder = globalThis as typeof globalThis & { __narxlaBozor?: MarketDb };
const statements = new WeakMap<MarketDb, Map<string, Database.Statement>>();
/** Bitta sahifa bir xil so'rovni yuzlab marta beradi: so'rov bir marta tayyorlanadi. */
function ready(db: MarketDb, sql: string): Database.Statement {
  const all = statements.get(db) ?? new Map<string, Database.Statement>();
  if (all.size === 0) statements.set(db, all);
  return all.get(sql) ?? all.set(sql, db.prepare(sql)).get(sql)!;
}
export const marketDb = (): MarketDb => (holder.__narxlaBozor ??= openMarket(process.env.MARKET_DB_PATH || "var/bozor.db"));

export interface OfferRow extends Offer {
  id: number;
  source: string;
  url: string;
  seen_at: string;
  changed_at: string | null;
  prev: number | null;
  tag: string | null;
  modified: string | null;
  failed_at: string | null;
  seller: string | null;
  reviews: number | null;
  orders: number | null;
  week: number | null;
  rating: number | null;
  photos: number | null;
  image: string | null;
  /** Marketdagi tovar va tur raqami, manzildan olinadi. */
  product: number | null;
  sku: number | null;
}
type Raw = Omit<OfferRow, "inStock"> & { in_stock: number };
const shaped = ({ in_stock, ...r }: Raw): OfferRow => ({ ...r, inStock: in_stock === 1 });
const FIELDS = "o.id, o.source, o.url, o.title, o.brand, o.code, o.category, o.price, o.old, o.in_stock, o.method, o.seen_at, o.changed_at, o.prev, o.tag, o.modified, o.failed_at, o.seller, o.reviews, o.orders, o.week, o.rating, o.photos, o.image, o.product, o.sku";
/** "...-123?skuId=45": faqat ko'p sotuvchili saytda. */
const numbers = (url: string) => { const m = /-(\d+)(?:\?skuId=(\d+))?$/.exec(url); return { product: m ? Number(m[1]) : null, sku: m?.[2] ? Number(m[2]) : null }; };

const dayOf = (at: Date) => new Date(at.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

/** O'qilgan narxni yozadi. Vaqt va manzil har doim birga: raqam manbasiz saqlanmaydi. */
export function saveOffer(db: MarketDb, source: string, url: string, o: Offer, at: Date, http: { tag: string | null; changed: string | null }): number {
  const now = at.toISOString();
  return db.transaction(() => {
    const old = db.prepare("SELECT id, price FROM offers WHERE url = ?").get(url) as { id: number; price: number } | undefined;
    const row = { source, url, title: o.title, brand: o.brand, code: o.code, category: o.category, price: o.price, old: o.old, stock: Number(o.inStock), method: o.method, now, tag: http.tag, modified: http.changed, seller: o.seller ?? null, reviews: o.reviews ?? null, orders: o.orders ?? null, week: o.week ?? null, rating: o.rating ?? null, photos: o.photos ?? null, image: o.image ?? null, ...(o.seller === undefined ? { product: null, sku: null } : numbers(url)) };
    const { id } = db.prepare(
      `INSERT INTO offers (source, url, title, brand, code, category, price, old, in_stock, method, seen_at, tag, modified, seller, reviews, orders, week, rating, photos, image, product, sku) VALUES (@source, @url, @title, @brand, @code, @category, @price, @old, @stock, @method, @now, @tag, @modified, @seller, @reviews, @orders, @week, @rating, @photos, @image, @product, @sku)
       ON CONFLICT (url) DO UPDATE SET title = excluded.title, brand = excluded.brand, code = excluded.code, category = excluded.category, old = excluded.old, in_stock = excluded.in_stock, method = excluded.method, seen_at = excluded.seen_at, tag = excluded.tag, modified = excluded.modified, seller = excluded.seller, reviews = excluded.reviews, orders = excluded.orders, week = excluded.week, rating = excluded.rating, photos = excluded.photos, image = excluded.image, product = excluded.product, sku = excluded.sku, gone_at = NULL,
         prev = CASE WHEN offers.price <> excluded.price THEN offers.price ELSE offers.prev END, changed_at = CASE WHEN offers.price <> excluded.price THEN excluded.seen_at ELSE offers.changed_at END, price = excluded.price
       RETURNING id`,
    ).get(row) as { id: number };
    markDay(db, id, o.price, at, o);
    return old?.id ?? id;
  })();
}
function markDay(db: MarketDb, offer: number, price: number, at: Date, d: Pick<Offer, "orders" | "week" | "reviews"> = {}) {
  db.prepare("INSERT INTO offer_days (offer, day, low, high, last, orders, week, reviews) VALUES (@offer, @day, @price, @price, @price, @orders, @week, @reviews) ON CONFLICT (offer, day) DO UPDATE SET low = min(low, @price), high = max(high, @price), last = @price, orders = coalesce(@orders, orders), week = coalesce(@week, week), reviews = coalesce(@reviews, reviews)").run({ offer, day: dayOf(at), price, orders: d.orders ?? null, week: d.week ?? null, reviews: d.reviews ?? null });
}
/** 304: sahifa o'zgarmagan, demak narx ham shu. */
export function touchOffer(db: MarketDb, o: { id: number; price: number }, at: Date) {
  db.prepare("UPDATE offers SET seen_at = ? WHERE id = ?").run(at.toISOString(), o.id);
  markDay(db, o.id, o.price, at);
}

/** Bitta tovar nomi uchun topilgan takliflar, eng ishonchlisi birinchi. */
export function offersFor(db: MarketDb, title: string): (OfferRow & { score: number; days: { day: string; last: number }[] })[] {
  const rows = ready(db, `SELECT ${FIELDS}, m.score FROM wants w JOIN matches m ON m.want = w.id JOIN offers o ON o.id = m.offer WHERE w.title = ? AND o.gone_at IS NULL ORDER BY o.in_stock DESC, o.price`).all(title) as (Raw & { score: number })[];
  const days = ready(db, "SELECT day, last FROM offer_days WHERE offer = ? ORDER BY day");
  return rows.map((r) => ({ ...shaped(r), score: r.score, days: days.all(r.id) as { day: string; last: number }[] }));
}
/** Yaqinda o'qilgan, sotuvda turgan hamma taklif. Bozorda yana nima borligini ko'rish uchun. */
export const recentOffers = (db: MarketDb, since: string, limit = 4_000) =>
  ready(db, "SELECT id, source, title, url, price, seen_at FROM offers WHERE in_stock = 1 AND gone_at IS NULL AND seen_at >= ? ORDER BY seen_at DESC LIMIT ?").all(since, limit) as Pick<OfferRow, "id" | "source" | "title" | "url" | "price" | "seen_at">[];
/** Shu nom nechta do'konda qidirilgan. 0: navbatda turibdi. */
export const lookedIn = (db: MarketDb, title: string): number => (ready(db, "SELECT count(*) n FROM looks l JOIN wants w ON w.id = l.want WHERE w.title = ?").get(title) as { n: number }).n;
export const offerAt = (db: MarketDb, url: string): OfferRow | null => {
  const r = ready(db, `SELECT ${FIELDS} FROM offers o WHERE o.url = ? AND o.gone_at IS NULL`).get(url) as Raw | undefined;
  return r ? shaped(r) : null;
};

/** Bitta sahifadagi hamma tur: manzili shu sahifaniki yoki uning "?" dan keyingi qismi bilan. '@' belgisi '?' dan keyingisi. */
// "+source": so'rov manzil indeksidan yuradi. Aks holda har sahifa uchun butun do'kon ko'rib chiqilardi.
const ON_PAGE = "+source = @source AND (url = @page OR (url >= @page || '?' AND url < @page || '@'))";
export const offersOn = (db: MarketDb, source: string, page: string): OfferRow[] =>
  (ready(db, `SELECT ${FIELDS} FROM offers o WHERE ${ON_PAGE} AND o.gone_at IS NULL ORDER BY o.seen_at DESC, o.id`).all({ source, page }) as Raw[]).map(shaped);
export const markPage = (db: MarketDb, field: "gone_at" | "failed_at", source: string, page: string, at: string, before = at) =>
  ready(db, `UPDATE offers SET ${field} = @at WHERE ${ON_PAGE} AND gone_at IS NULL AND seen_at < @before`).run({ source, page, at, before }).changes;
/** Marketdagi raqami bo'yicha: turi aytilmagan bo'lsa, sotuvda turgan eng arzoni. */
export function offerOf(db: MarketDb, source: string, product: number, sku: number | null): OfferRow | null {
  const r = ready(db, `SELECT ${FIELDS} FROM offers o WHERE o.source = ? AND o.product = ? AND (? IS NULL OR o.sku = ?) AND o.gone_at IS NULL ORDER BY o.in_stock DESC, o.price LIMIT 1`).get(source, product, sku, sku) as Raw | undefined;
  return r ? shaped(r) : null;
}

/** Sotuvchining shu tovari qidirilganmi va unga o'xshash deb topilgan sahifalar, yaqini oldin. */
export function peersFor(db: MarketDb, own: number): { looked: string | null; list: { product: number; near: number; offers: OfferRow[] }[] } {
  const row = ready(db, "SELECT looked_at FROM owns WHERE product = ?").get(own) as { looked_at: string | null } | undefined;
  const list = ready(db, "SELECT product, near FROM peers WHERE own = ? AND near > 0 ORDER BY near DESC, product").all(own) as { product: number; near: number }[];
  return { looked: row?.looked_at ?? null, list: list.map((p) => ({ ...p, offers: offersAt(db, p.product) })) };
}
/** Marketdagi bitta tovarning hamma turi. */
export const offersAt = (db: MarketDb, product: number): OfferRow[] =>
  (ready(db, `SELECT ${FIELDS} FROM offers o WHERE o.source = 'uzum' AND o.product = ? AND o.gone_at IS NULL ORDER BY o.in_stock DESC, o.price`).all(product) as Raw[]).map(shaped);

/** Nomidan topilgan o'xshashlar: nechta do'kondan qidirilgan va sahifalar, yaqini oldin. Navbatda yo'q tovarga null. */
export function seekOf(db: MarketDb, title: string): { looked: number; /** Qidirib bo'lingan do'konlar. */ sources: string[]; list: { source: string; page: string; near: number; offers: OfferRow[] }[] } | null {
  const row = ready(db, "SELECT id FROM seeks WHERE title = ?").get(title) as { id: number } | undefined;
  if (!row) return null;
  const list = ready(db, "SELECT source, page, near FROM seek_pages WHERE seek = ? AND near > 0 ORDER BY near DESC, page").all(row.id) as { source: string; page: string; near: number }[];
  const sources = ready(db, "SELECT source FROM seek_looks WHERE seek = ? ORDER BY source").pluck().all(row.id) as string[];
  return { looked: sources.length, sources, list: list.map((p) => ({ ...p, offers: offersOn(db, p.source, p.page).sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price) })) };
}

/* Yig'uvchi boshqa kompyuterda ishlasa: serverdan navbat olinadi, topilgan narxlar qaytariladi. Foydalanuvchiga tegishli narsa yo'q. */
export interface Queue { wants: string[]; links: string[]; /** Marketdagi raqamlar, muhimi oldin. */ owns?: number[]; seeks?: Seek[] }
export interface Seek { title: string; kind: string; own: number | null; /** Ommabop tovar, sotuvchi yozmagan. */ wide?: number }
export const queueOf = (db: MarketDb): Queue => ({
  wants: (db.prepare("SELECT title FROM wants ORDER BY id").all() as { title: string }[]).map((x) => x.title),
  links: (db.prepare("SELECT url FROM links ORDER BY url").all() as { url: string }[]).map((x) => x.url),
  owns: (db.prepare("SELECT product FROM owns ORDER BY rank, product").all() as { product: number }[]).map((x) => x.product),
  seeks: db.prepare("SELECT title, kind, own, wide FROM seeks ORDER BY wide, id").all() as Seek[],
});
export interface Haul {
  sources: { id: string; listed_at: string | null; read_at: string | null; listed: number }[];
  /** Bir marta ham ochilmagan do'konlar: saytda "navbatda" emas, "javob bermayapti" deb turadi. */
  shut?: string[];
  offers: (Offer & { source: string; url: string; seen_at: string })[];
  matches: { title: string; url: string; score: number }[];
  owns?: { product: number; looked_at: string }[];
  peers?: { own: number; product: number; near: number }[];
  /** Qaysi nom qaysi do'konda qachon qidirilgan: yarim yo'lda to'xtagan yurish qolganini "qidirildi" demaydi. */
  looks?: { title: string; source: string; at: string }[];
  seekLooks?: { title: string; source: string; at: string }[];
  seekPages?: { title: string; source: string; page: string; near: number }[];
}
/** Manzilning sahifa qismi: ko'p turli sahifada tur raqami tushib qoladi. */
const PAGE = "CASE WHEN instr(o.url, '?skuId=') > 0 THEN substr(o.url, 1, instr(o.url, '?skuId=') - 1) ELSE o.url END";
/** Kerakli narxlar: qidirilgan nomga mos kelgani va egasi bergan havoladagisi. */
export function haulOf(db: MarketDb, sources: string[], since: string): Haul {
  const mark = sources.map(() => "?").join(",");
  const own = sources.includes("uzum") ? "OR (o.source = 'uzum' AND (o.product IN (SELECT product FROM owns) OR o.product IN (SELECT product FROM peers WHERE near > 0)))" : "";
  const offers = (db.prepare(`SELECT ${FIELDS} FROM offers o WHERE o.source IN (${mark}) AND o.gone_at IS NULL AND o.seen_at >= ? AND (EXISTS (SELECT 1 FROM matches m WHERE m.offer = o.id) OR EXISTS (SELECT 1 FROM links l WHERE o.url = l.url OR (o.url >= l.url || '?' AND o.url < l.url || '@')) OR EXISTS (SELECT 1 FROM seek_pages k WHERE k.near > 0 AND k.page = ${PAGE}) ${own})`).all(...sources, since) as Raw[]).map(shaped)
    .map(({ source, url, seen_at, title, brand, code, category, price, old, inStock, method, seller, reviews, orders, week, rating, photos, image, product }) => ({ source, url, seen_at, title, brand, code, category, price, old, inStock, method, image, ...(product !== null && { seller, reviews, orders, week, rating, photos }) }));
  return {
    sources: db.prepare(`SELECT s.id, s.listed_at, s.read_at, (SELECT count(*) FROM pages p WHERE p.source = s.id) listed FROM sources s WHERE s.id IN (${mark}) AND s.read_at IS NOT NULL AND s.stopped_at IS NULL`).all(...sources) as Haul["sources"],
    shut: db.prepare(`SELECT id FROM sources WHERE id IN (${mark}) AND read_at IS NULL AND stop IS NOT NULL`).pluck().all(...sources) as string[],
    offers,
    matches: db.prepare(`SELECT w.title, o.url, m.score FROM matches m JOIN wants w ON w.id = m.want JOIN offers o ON o.id = m.offer WHERE o.source IN (${mark}) AND o.gone_at IS NULL AND o.seen_at >= ?`).all(...sources, since) as Haul["matches"],
    looks: db.prepare(`SELECT w.title, l.source, l.at FROM looks l JOIN wants w ON w.id = l.want WHERE l.source IN (${mark})`).all(...sources) as Haul["looks"],
    seekLooks: db.prepare(`SELECT s.title, l.source, l.at FROM seek_looks l JOIN seeks s ON s.id = l.seek WHERE l.source IN (${mark})`).all(...sources) as Haul["seekLooks"],
    seekPages: db.prepare(`SELECT s.title, p.source, p.page, p.near FROM seek_pages p JOIN seeks s ON s.id = p.seek WHERE p.near > 0 AND p.source IN (${mark})`).all(...sources) as Haul["seekPages"],
    ...(own && {
      owns: db.prepare("SELECT product, looked_at FROM owns WHERE looked_at IS NOT NULL").all() as Haul["owns"],
      peers: db.prepare("SELECT own, product, near FROM peers WHERE near > 0").all() as Haul["peers"],
    }),
  };
}
/** Eskirog'i yangisini bosib ketmaydi. Qaytadi: yozilgan narxlar soni. */
export function takeHaul(db: MarketDb, haul: Haul): number {
  return db.transaction(() => {
    let n = 0;
    for (const { source, url, seen_at, ...offer } of haul.offers) {
      const old = offerAt(db, url);
      // Vaqti bir xil bo'lsa, faqat avval yetib kelmagan rasm soni uchun qayta yoziladi.
      if (old && (old.seen_at > seen_at || (old.seen_at === seen_at && !(old.photos === null && offer.photos) && !(old.image === null && offer.image)))) continue;
      saveOffer(db, source, url, offer, new Date(seen_at), { tag: null, changed: null });
      n++;
    }
    const put = db.prepare("INSERT INTO matches (want, offer, score) SELECT w.id, o.id, @score FROM wants w, offers o WHERE w.title = @title AND o.url = @url ON CONFLICT (want, offer) DO UPDATE SET score = excluded.score");
    for (const m of haul.matches) put.run(m);
    const look = db.prepare("UPDATE owns SET looked_at = ? WHERE product = ?");
    for (const o of haul.owns ?? []) look.run(o.looked_at, o.product);
    const kin = db.prepare("INSERT INTO peers (own, product, near) SELECT product, @product, @near FROM owns WHERE product = @own ON CONFLICT (own, product) DO UPDATE SET near = excluded.near");
    for (const p of haul.peers ?? []) kin.run(p);
    for (const s of haul.sources) {
      db.prepare("INSERT INTO sources (id, listed_at, read_at, listed) VALUES (@id, @listed_at, @read_at, @listed) ON CONFLICT (id) DO UPDATE SET listed_at = excluded.listed_at, read_at = excluded.read_at, listed = excluded.listed, failed = 0, stopped_at = NULL, stop = NULL, detail = NULL").run(s);
      // Yig'ish ketayotganda qo'shilgan nom hali qidirilmagan: u navbatda qoladi.
      if (!haul.looks) db.prepare("INSERT INTO looks (want, source, at) SELECT id, @id, @read_at FROM wants WHERE asked_at <= @read_at ON CONFLICT (want, source) DO UPDATE SET at = excluded.at").run({ id: s.id, read_at: s.read_at });
    }
    const shut = db.prepare("INSERT INTO sources (id, stopped_at, stop) VALUES (?, ?, 'down') ON CONFLICT (id) DO UPDATE SET stopped_at = excluded.stopped_at, stop = excluded.stop WHERE read_at IS NULL");
    for (const id of haul.shut ?? []) shut.run(id, new Date().toISOString());
    const looked = db.prepare("INSERT INTO looks (want, source, at) SELECT id, @source, @at FROM wants WHERE title = @title ON CONFLICT (want, source) DO UPDATE SET at = max(at, excluded.at)");
    for (const l of haul.looks ?? []) looked.run(l);
    const sought = db.prepare("INSERT INTO seek_looks (seek, source, at) SELECT id, @source, @at FROM seeks WHERE title = @title ON CONFLICT (seek, source) DO UPDATE SET at = max(at, excluded.at)");
    for (const l of haul.seekLooks ?? []) sought.run(l);
    const near = db.prepare("INSERT INTO seek_pages (seek, source, page, near) SELECT id, @source, @page, @near FROM seeks WHERE title = @title ON CONFLICT (seek, page) DO UPDATE SET near = excluded.near");
    for (const p of haul.seekPages ?? []) near.run(p);
    return n;
  })();
}

export interface Health {
  id: string;
  listed_at: string | null;
  read_at: string | null;
  stopped_at: string | null;
  stop: string | null;
  pages: number;
  offers: number;
  fresh: number;
  asked: number;
  read: number;
  same: number;
  failed: number;
  proved: number;
  ms: number;
}
/** Manbalar sahifasi va ichki nazorat uchun: hammasi o'lchangan sonlar. */
export function health(db: MarketDb, now = new Date(), freshHours = 48): Health[] {
  return db.prepare(
    `SELECT s.id, s.listed_at, s.read_at, s.stopped_at, s.stop,
      coalesce(s.listed, (SELECT count(*) FROM pages p WHERE p.source = s.id)) AS pages,
      (SELECT count(*) FROM offers o WHERE o.source = s.id AND o.gone_at IS NULL) AS offers,
      (SELECT count(*) FROM offers o WHERE o.source = s.id AND o.gone_at IS NULL AND o.seen_at >= @since) AS fresh,
      coalesce(sum(r.asked), 0) AS asked, coalesce(sum(r.read), 0) AS read, coalesce(sum(r.same), 0) AS same, coalesce(sum(r.failed), 0) AS failed, coalesce(sum(r.proved), 0) AS proved, coalesce(sum(r.ms), 0) AS ms
     FROM sources s LEFT JOIN runs r ON r.source = s.id AND r.day >= @week GROUP BY s.id ORDER BY s.id`,
  ).all({ since: new Date(now.getTime() - freshHours * 3_600_000).toISOString(), week: dayOf(new Date(now.getTime() - 7 * 86_400_000)) }) as Health[];
}
