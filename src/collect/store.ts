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
}
type Raw = Omit<OfferRow, "inStock"> & { in_stock: number };
const shaped = ({ in_stock, ...r }: Raw): OfferRow => ({ ...r, inStock: in_stock === 1 });
const FIELDS = "o.id, o.source, o.url, o.title, o.brand, o.code, o.category, o.price, o.old, o.in_stock, o.method, o.seen_at, o.changed_at, o.prev, o.tag, o.modified, o.failed_at";

const dayOf = (at: Date) => new Date(at.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

/** O'qilgan narxni yozadi. Vaqt va manzil har doim birga: raqam manbasiz saqlanmaydi. */
export function saveOffer(db: MarketDb, source: string, url: string, o: Offer, at: Date, http: { tag: string | null; changed: string | null }): number {
  const now = at.toISOString();
  return db.transaction(() => {
    const old = db.prepare("SELECT id, price FROM offers WHERE url = ?").get(url) as { id: number; price: number } | undefined;
    const row = { source, url, title: o.title, brand: o.brand, code: o.code, category: o.category, price: o.price, old: o.old, stock: Number(o.inStock), method: o.method, now, tag: http.tag, modified: http.changed };
    const { id } = db.prepare(
      `INSERT INTO offers (source, url, title, brand, code, category, price, old, in_stock, method, seen_at, tag, modified) VALUES (@source, @url, @title, @brand, @code, @category, @price, @old, @stock, @method, @now, @tag, @modified)
       ON CONFLICT (url) DO UPDATE SET title = excluded.title, brand = excluded.brand, code = excluded.code, category = excluded.category, old = excluded.old, in_stock = excluded.in_stock, method = excluded.method, seen_at = excluded.seen_at, tag = excluded.tag, modified = excluded.modified, gone_at = NULL,
         prev = CASE WHEN offers.price <> excluded.price THEN offers.price ELSE offers.prev END, changed_at = CASE WHEN offers.price <> excluded.price THEN excluded.seen_at ELSE offers.changed_at END, price = excluded.price
       RETURNING id`,
    ).get(row) as { id: number };
    markDay(db, id, o.price, at);
    return old?.id ?? id;
  })();
}
function markDay(db: MarketDb, offer: number, price: number, at: Date) {
  db.prepare("INSERT INTO offer_days (offer, day, low, high, last) VALUES (@offer, @day, @price, @price, @price) ON CONFLICT (offer, day) DO UPDATE SET low = min(low, @price), high = max(high, @price), last = @price").run({ offer, day: dayOf(at), price });
}
/** 304: sahifa o'zgarmagan, demak narx ham shu. */
export function touchOffer(db: MarketDb, o: { id: number; price: number }, at: Date) {
  db.prepare("UPDATE offers SET seen_at = ? WHERE id = ?").run(at.toISOString(), o.id);
  markDay(db, o.id, o.price, at);
}

/** Bitta tovar nomi uchun topilgan takliflar, eng ishonchlisi birinchi. */
export function offersFor(db: MarketDb, title: string): (OfferRow & { score: number; days: { day: string; last: number }[] })[] {
  const rows = db.prepare(`SELECT ${FIELDS}, m.score FROM wants w JOIN matches m ON m.want = w.id JOIN offers o ON o.id = m.offer WHERE w.title = ? AND o.gone_at IS NULL ORDER BY o.in_stock DESC, o.price`).all(title) as (Raw & { score: number })[];
  const days = db.prepare("SELECT day, last FROM offer_days WHERE offer = ? ORDER BY day");
  return rows.map((r) => ({ ...shaped(r), score: r.score, days: days.all(r.id) as { day: string; last: number }[] }));
}
/** Yaqinda o'qilgan, sotuvda turgan hamma taklif. Bozorda yana nima borligini ko'rish uchun. */
export const recentOffers = (db: MarketDb, since: string, limit = 4_000) =>
  db.prepare("SELECT id, source, title, url, price, seen_at FROM offers WHERE in_stock = 1 AND gone_at IS NULL AND seen_at >= ? ORDER BY seen_at DESC LIMIT ?").all(since, limit) as Pick<OfferRow, "id" | "source" | "title" | "url" | "price" | "seen_at">[];
/** Shu nom nechta do'konda qidirilgan. 0: navbatda turibdi. */
export const lookedIn = (db: MarketDb, title: string): number => (db.prepare("SELECT count(*) n FROM looks l JOIN wants w ON w.id = l.want WHERE w.title = ?").get(title) as { n: number }).n;
export const offerAt = (db: MarketDb, url: string): OfferRow | null => {
  const r = db.prepare(`SELECT ${FIELDS} FROM offers o WHERE o.url = ? AND o.gone_at IS NULL`).get(url) as Raw | undefined;
  return r ? shaped(r) : null;
};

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
      (SELECT count(*) FROM pages p WHERE p.source = s.id) AS pages,
      (SELECT count(*) FROM offers o WHERE o.source = s.id AND o.gone_at IS NULL) AS offers,
      (SELECT count(*) FROM offers o WHERE o.source = s.id AND o.gone_at IS NULL AND o.seen_at >= @since) AS fresh,
      coalesce(sum(r.asked), 0) AS asked, coalesce(sum(r.read), 0) AS read, coalesce(sum(r.same), 0) AS same, coalesce(sum(r.failed), 0) AS failed, coalesce(sum(r.proved), 0) AS proved, coalesce(sum(r.ms), 0) AS ms
     FROM sources s LEFT JOIN runs r ON r.source = s.id AND r.day >= @week GROUP BY s.id ORDER BY s.id`,
  ).all({ since: new Date(now.getTime() - freshHours * 3_600_000).toISOString(), week: dayOf(new Date(now.getTime() - 7 * 86_400_000)) }) as Health[];
}
