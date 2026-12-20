import { closeness } from "@/core/match";
import { ALIKE, codes, likeness } from "@/core/same";
import { searchLatin } from "@/i18n/script";
import { Halt, Reader, type Stop, type Transport } from "./http";
import { locations, nameInUrl } from "./page";
import { commonTitle, kinQuery, kinship, promise } from "./peers";
import { pageOf, type Shop } from "./shops";
import { markPage, offersAt, offersOn, saveOffer, touchOffer, type MarketDb } from "./store";

const HOUR = 3_600_000;
const LIST_DAYS = 7;
/** Har do'konda bitta tovar uchun eng ko'pi shuncha sahifa ochiladi. */
const TRIES = 3;
const FOUND_DAYS = 3;
/** Bitta do'kon xaritasidan eng ko'pi bilan shuncha manzil: baza cheksiz o'smasin. */
const MOST_PAGES = 600_000;
/** Ketma-ket shuncha sahifa o'qilmasa, sayt tuzilishi o'zgargan deb olinadi va manba to'xtaydi. */
const SHAPE_LIMIT = 5;
/** Bitta sahifa ochilmasa, o'tkazib yuboriladi. Ketma-ket shunchasi ochilmasa, sayt ishlamayapti. */
const DOWN_LIMIT = 3;
/** O'xshash tovarlar: shunchasi topilguncha har kuni bir nechta yangi sahifa ochiladi. */
const KIN = { enough: 12, first: 8, perDay: 6, most: 40 };

export interface Run { db: MarketDb; shop: Shop; agent: string; now?: () => Date; transport?: Transport; wait?: (ms: number) => Promise<void>; log?: (line: Record<string, string | number>) => void }
const day = (at: Date) => new Date(at.getTime() + 5 * HOUR).toISOString().slice(0, 10);

/** Bitta manbaning bir navbati: kerak bo'lsa ro'yxatni yangilaydi, yangi tovarlarni qidiradi, eski narxlarni qayta o'qiydi. */
export class Collector {
  private readonly reader: Reader;
  private readonly now: () => Date;
  private strange = 0;
  private down = 0;
  /** Shu navbatda oldin o'qilgan sahifalardan nechtasi so'raldi va umuman nechta sahifa javob berdi. */
  private old = 0;
  private answered = 0;
  constructor(private readonly r: Run) {
    this.now = r.now ?? (() => new Date());
    this.reader = new Reader(r.shop, r.agent, r.transport, r.wait);
    r.db.prepare("INSERT OR IGNORE INTO sources (id) VALUES (?)").run(r.shop.id);
  }
  private count(field: "asked" | "read" | "same" | "failed" | "proved", extra: { ms?: number; bytes?: number } = {}) {
    this.r.db.prepare(`INSERT INTO runs (source, day, ${field}, ms, bytes) VALUES (@s, @d, 1, @ms, @bytes) ON CONFLICT (source, day) DO UPDATE SET ${field} = ${field} + 1, ms = ms + @ms, bytes = bytes + @bytes`).run({ s: this.r.shop.id, d: day(this.now()), ms: extra.ms ?? 0, bytes: extra.bytes ?? 0 });
  }
  private state() {
    return this.r.db.prepare("SELECT * FROM sources WHERE id = ?").get(this.r.shop.id) as { listed_at: string | null; stopped_at: string | null; failed: number; stop: Stop | null };
  }
  /** To'sib qo'yilsa yoki shakli o'zgarsa, manba to'xtaydi. Uni faqat odam qayta yoqadi. Tarmoq xatosida ertaga o'zi qayta uriniladi. */
  private stop(why: Stop, detail: string) {
    const hard = why === "blocked" || why === "robots" || why === "shape";
    this.r.db.prepare("UPDATE sources SET failed = failed + 1, stop = @why, detail = @detail, stopped_at = CASE WHEN @hard = 1 OR failed >= 4 THEN @at ELSE stopped_at END WHERE id = @id").run({ why, detail: detail.slice(0, 120), hard: Number(hard), at: this.now().toISOString(), id: this.r.shop.id });
    this.r.log?.({ source: this.r.shop.id, stop: why });
  }

  async run(): Promise<Stop | "done"> {
    if (this.state().stopped_at) return "blocked";
    try {
      await this.list();
      await this.look();
      await this.refresh();
      await this.kin();
      // Tanish sahifalarning birortasi ham ochilmagan bo'lsa, navbat tugagan bo'lsa ham "o'qildi" deyilmaydi.
      const silent = this.old > 0 && this.answered === 0;
      this.r.db.prepare("UPDATE sources SET failed = 0, stop = ?, detail = NULL WHERE id = ?").run(silent ? "down" : null, this.r.shop.id);
      return silent ? "down" : "done";
    } catch (e) {
      if (!(e instanceof Halt)) throw e;
      if (e.why !== "budget") this.stop(e.why, e.message);
      return e.why;
    }
  }

  /** Sayt xaritasidan tovar manzillari. Haftada bir marta, sahifalarning o'zi ochilmaydi. */
  async list(): Promise<number> {
    const { db, shop } = this.r;
    const listed = this.state().listed_at;
    if (listed && this.now().getTime() - Date.parse(listed) < LIST_DAYS * 24 * HOUR) return 0;
    const at = this.now().toISOString();
    const put = db.prepare("INSERT INTO pages (source, url, words, changed, listed_at) VALUES (@s, @url, @words, @changed, @at) ON CONFLICT (url) DO UPDATE SET changed = excluded.changed, listed_at = excluded.listed_at");
    let total = 0;
    const most = shop.most ?? MOST_PAGES;
    const take = (xml: string) => {
      // Bir tovarning turlari alohida manzil bo'lib kelishi mumkin, sahifasi esa bitta.
      const goods = [...new Map(locations(xml).filter((x) => shop.goods.test(x.url)).map((x) => [pageOf(shop, x.url), x.changed])).entries()].slice(0, most - total);
      db.transaction(() => { for (const [url, changed] of goods) put.run({ s: shop.id, url, words: nameInUrl(url), changed, at }); })();
      total += goods.length;
    };
    const first = (await this.reader.get(shop.sitemap)).text!;
    take(first);
    for (const inner of locations(first).filter((x) => shop.maps.test(x.url))) {
      if (total >= most) break;
      take((await this.reader.get(inner.url)).text!);
      this.r.log?.({ source: shop.id, listed: total });
    }
    if (total === 0) throw new Halt("shape", "xaritada tovar yo'q");
    db.prepare("DELETE FROM pages WHERE source = ? AND listed_at < ?").run(shop.id, at);
    db.prepare("UPDATE sources SET listed_at = ? WHERE id = ?").run(at, shop.id);
    return total;
  }

  /** Nomi bo'yicha nomzodlar, sahifa ochmasdan: manzildagi so'zlardan. */
  candidates(title: string): string[] {
    const { db, shop } = this.r;
    const tokens = [...new Set([...codes(title), ...(searchLatin(title).match(/[a-z\d]+/g) ?? [])])].filter((w) => w.length > 1).slice(0, 14);
    if (tokens.length === 0) return [];
    const rows = db.prepare("SELECT p.url, p.words FROM page_words JOIN pages p ON p.id = page_words.rowid WHERE page_words MATCH ? AND p.source = ? ORDER BY bm25(page_words) LIMIT 60").all(tokens.map((w) => `"${w}"`).join(" OR "), shop.id) as { url: string; words: string }[];
    return rows
      .map((r) => ({ url: r.url, score: likeness(title, r.words), near: closeness(title, r.words) }))
      .filter((x) => x.score >= ALIKE - 10)
      .sort((a, b) => b.score - a.score || b.near - a.near)
      .slice(0, shop.tries ?? TRIES)
      .map((x) => x.url);
  }

  /** Navbat kutmaydigan yo'l: faqat hali qidirilmagan nomlar. Ro'yxat olinmagan yoki manba to'xtagan bo'lsa, hech narsa so'ralmaydi. */
  async quick(): Promise<number> {
    const { db, shop } = this.r;
    if (this.state().stopped_at || !this.state().listed_at) return 0;
    const since = new Date(this.now().getTime() - 45 * 24 * HOUR).toISOString();
    const { n } = db.prepare("SELECT count(*) n FROM wants w WHERE w.asked_at >= ? AND NOT EXISTS (SELECT 1 FROM looks l WHERE l.want = w.id AND l.source = ?)").get(since, shop.id) as { n: number };
    const { m } = db.prepare("SELECT count(*) m FROM owns WHERE looked_at IS NULL AND ? = 'uzum'").get(shop.id) as { m: number };
    if (n + m === 0) return 0;
    try { await this.look(true); await this.kin(true); } catch (e) {
      if (!(e instanceof Halt)) throw e;
      if (e.why !== "budget") this.stop(e.why, e.message);
    }
    return n + m;
  }

  async look(fresh = false): Promise<void> {
    const { db, shop } = this.r;
    const since = new Date(this.now().getTime() - 45 * 24 * HOUR).toISOString();
    const again = new Date(this.now().getTime() - FOUND_DAYS * 24 * HOUR).toISOString();
    const wants = db.prepare("SELECT w.id, w.title FROM wants w LEFT JOIN looks l ON l.want = w.id AND l.source = ? WHERE w.asked_at >= ? AND (l.at IS NULL OR l.at < ?) ORDER BY l.at IS NOT NULL, l.at, w.asked_at DESC, w.id DESC LIMIT 400").all(shop.id, since, fresh ? "" : again) as { id: number; title: string }[];
    for (const w of wants) {
      for (const url of this.candidates(w.title)) {
        const known = offersOn(db, shop.id, url)[0];
        if (!known || this.now().getTime() - Date.parse(known.seen_at) >= FOUND_DAYS * 24 * HOUR) await this.page(url);
        for (const offer of offersOn(db, shop.id, url)) {
          const score = likeness(w.title, offer.title);
          if (score >= ALIKE) db.prepare("INSERT INTO matches (want, offer, score) VALUES (?, ?, ?) ON CONFLICT (want, offer) DO UPDATE SET score = excluded.score").run(w.id, offer.id, score);
          else db.prepare("DELETE FROM matches WHERE want = ? AND offer = ?").run(w.id, offer.id);
        }
      }
      db.prepare("INSERT INTO looks (want, source, at) VALUES (?, ?, ?) ON CONFLICT (want, source) DO UPDATE SET at = excluded.at").run(w.id, shop.id, this.now().toISOString());
    }
    db.prepare("UPDATE sources SET read_at = ? WHERE id = ?").run(this.now().toISOString(), shop.id);
  }

  /**
   * Sotuvchi tovarining o'z sahifasi (kuniga bir marta) va shu bo'limdagi o'xshash tovarlar.
   * Avval hamma o'z sahifalari, keyin o'xshashlar: so'rov chegarasi tugasa, eng muhimi o'qilgan bo'ladi.
   */
  async kin(fresh = false): Promise<void> {
    const { db, shop } = this.r;
    if (shop.id !== "uzum") return;
    const owns = (db.prepare("SELECT product, looked_at FROM owns ORDER BY rank, product").all() as { product: number; looked_at: string | null }[]).filter((o) => !fresh || o.looked_at === null);
    if (owns.length === 0) return;
    const idOf = (url: string) => Number(/-(\d+)(?:\?|$)/.exec(url)?.[1] ?? 0);
    const home = new Map<number, string>();
    const ids = new Set(owns.map((o) => o.product));
    for (const { url } of db.prepare("SELECT url FROM pages WHERE source = ?").iterate(shop.id) as Iterable<{ url: string }>) { const id = idOf(url); if (ids.has(id)) home.set(id, url); }
    const today = new Date(`${day(this.now())}T00:00:00+05:00`).getTime();
    const stale = new Date(this.now().getTime() - FOUND_DAYS * 24 * HOUR).getTime();
    const seen = (product: number) => Math.max(0, ...offersAt(db, product).map((o) => Date.parse(o.seen_at)));
    for (const o of owns) { const url = home.get(o.product); if (url && seen(o.product) < today) await this.page(url); }

    const put = db.prepare("INSERT INTO peers (own, product, near) VALUES (?, ?, ?) ON CONFLICT (own, product) DO UPDATE SET near = excluded.near");
    const find = db.prepare("SELECT p.url, p.words FROM page_words JOIN pages p ON p.id = page_words.rowid WHERE page_words MATCH ? AND p.source = ? ORDER BY bm25(page_words) LIMIT 600");
    // Hali qidirilmagani birinchi: so'rov chegarasi har kuni bir xil joyda tugasa, oxiridagilarga navbat umuman yetmasdi.
    const turns = [...owns.filter((o) => o.looked_at === null), ...owns.filter((o) => o.looked_at !== null)];
    for (const o of turns) {
      const page = offersAt(db, o.product);
      const own = page[0] && { ...page[0], title: commonTitle(page.map((x) => x.title)) };
      const query = own && kinQuery(own.title);
      if (own && query) {
        const known = new Map((db.prepare("SELECT product, near FROM peers WHERE own = ?").all(o.product) as { product: number; near: number }[]).map((x) => [x.product, x.near]));
        // Qoida o'zgarsa yoki nom tahrirlansa, ilgari ochilganlari ham qayta baholanadi: sahifa qayta so'ralmaydi.
        for (const product of known.keys()) { const got = offersAt(db, product)[0]; if (!got) continue; const near = got.seller !== own.seller ? kinship(own, got) : 0; put.run(o.product, product, near); known.set(product, near); }
        let good = [...known.values()].filter((n) => n > 0).length;
        // Topilganlari uch kunda bir yangilanadi: buyurtma va narx kunma-kun keskin o'zgarmaydi. Rasmi hali yozilmagani navbat kutmaydi.
        for (const [product, near] of known) { const old = near > 0 ? offersAt(db, product)[0] : undefined; if (old && Date.parse(old.seen_at) < (old.image === null ? today : stale)) await this.page(pageOf(shop, old.url)); }
        let left = Math.min(o.looked_at === null ? KIN.first : KIN.perDay, KIN.most - known.size);
        const list = good < KIN.enough && left > 0 ? (find.all(query, shop.id) as { url: string; words: string }[]).map((x) => ({ url: x.url, hope: promise(own.title, x.words) })).filter((x) => x.hope > 0).sort((a, b) => b.hope - a.hope) : [];
        for (const { url } of list) {
          if (left <= 0 || good >= KIN.enough) break;
          const product = idOf(url);
          if (known.has(product) || ids.has(product)) continue;
          if (seen(product) < stale) { left--; await this.page(url); }
          const got = offersAt(db, product)[0];
          const near = got && got.seller !== own.seller ? kinship(own, got) : 0;
          put.run(o.product, product, near);
          known.set(product, near);
          if (near > 0) good++;
        }
      }
      // Sahifasi ro'yxatda yo'q tovar ham qidirilgan hisoblanadi: odamga "kuting" deb turilmaydi.
      db.prepare("UPDATE owns SET looked_at = ? WHERE product = ?").run(this.now().toISOString(), o.product);
    }
  }

  async refresh(): Promise<void> {
    // Kuniga bir marta: bugun (Toshkent vaqti) o'qilgan sahifa qayta so'ralmaydi.
    const before = new Date(`${day(this.now())}T00:00:00+05:00`).toISOString();
    const due = this.r.db.prepare("SELECT DISTINCT o.url, o.seen_at, o.failed_at FROM offers o JOIN matches m ON m.offer = o.id WHERE o.source = ? AND o.gone_at IS NULL AND o.seen_at < ? AND (o.failed_at IS NULL OR o.failed_at < ?) ORDER BY o.failed_at IS NOT NULL AND o.failed_at > o.seen_at, o.seen_at").all(this.r.shop.id, before, before) as { url: string }[];
    const links = (this.r.db.prepare("SELECT l.url FROM links l LEFT JOIN offers o ON o.url = l.url WHERE (o.url IS NULL OR o.seen_at < ?) AND (l.tried_at IS NULL OR l.tried_at < ?)").all(before, before) as { url: string }[]).filter((l) => this.r.shop.goods.test(l.url));
    const tried = this.r.db.prepare("UPDATE links SET tried_at = ? WHERE url = ?");
    for (const l of links) tried.run(this.now().toISOString(), l.url);
    for (const url of new Set([...due, ...links].map((x) => pageOf(this.r.shop, x.url)))) {
      await this.page(url);
    }
    this.r.db.prepare("UPDATE sources SET read_at = ? WHERE id = ?").run(this.now().toISOString(), this.r.shop.id);
  }

  /** Bitta sahifa. Yo'qolgan tovar belgilanadi, g'alati sahifalar ketma-ket kelsa, manba to'xtaydi. */
  async page(url: string): Promise<void> {
    const { db, shop } = this.r;
    const known = offersOn(db, shop.id, url)[0];
    // Sayt qoidasi o'qilmasa, bu bitta sahifaning emas, butun saytning uzilishi: navbat shu yerda tugaydi.
    await this.reader.about();
    if (known) this.old++;
    try {
      this.count("asked");
      const got = await this.reader.get(url, { tag: known?.tag, changed: known?.modified });
      this.answered++;
      if (got.text === null) {
        this.down = 0;
        if (known) touchOffer(db, known, this.now());
        this.count("same", got);
        return;
      }
      const at = this.now();
      const found = shop.all ? shop.all(got.text) : [{ url, offer: shop.read(got.text) }];
      db.transaction(() => {
        // Begona manzil yozuvda bo'lsa ham saqlanmaydi. Sahifadan olib tashlangan tur ham yo'qolgan deb belgilanadi.
        for (const x of found) if (pageOf(shop, x.url) === url) saveOffer(db, shop.id, x.url, x.offer, at, { tag: got.tag, changed: got.changed });
        if (shop.all) markPage(db, "gone_at", shop.id, url, at.toISOString());
      })();
      this.count("read", got);
      if (found.some((x) => x.offer.method === "jsonld+text")) this.count("proved");
      this.strange = this.down = 0;
    } catch (e) {
      if (!(e instanceof Halt) || e.why === "budget" || e.why === "blocked") throw e;
      this.count("failed");
      if (e.why === "gone") {
        this.answered++;
        markPage(db, "gone_at", shop.id, url, this.now().toISOString(), "9");
        return;
      }
      markPage(db, "failed_at", shop.id, url, this.now().toISOString(), "9");
      // Odam bergan havola tovar sahifasi bo'lmasligi mumkin, avval ham ochilmagan sahifa esa o'lgan bo'lishi mumkin: ikkalasi ham manbani to'xtatmaydi.
      const given = known ? known.failed_at !== null && known.failed_at > known.seen_at : db.prepare("SELECT 1 FROM links WHERE url = ?").get(url) !== undefined;
      if (!given && e.why === "shape" && ++this.strange >= SHAPE_LIMIT) throw e;
      if (!given && e.why === "down" && ++this.down >= DOWN_LIMIT) throw e;
    }
  }
}

/** Sotuvchi o'zi bergan sahifalar ham kuniga bir marta o'qiladi. Ro'yxatdan chiqqani o'chadi. */
export function follow(db: MarketDb, urls: Iterable<string>, at = new Date()): void {
  db.transaction(() => {
    const now = at.toISOString();
    for (const u of new Set(urls)) db.prepare("INSERT INTO links (url, asked_at) VALUES (?, ?) ON CONFLICT (url) DO UPDATE SET asked_at = excluded.asked_at").run(u, now);
    db.prepare("DELETE FROM links WHERE asked_at < ?").run(now);
  })();
}
/** Sotuvchilar tovarining marketdagi raqamlari, muhimi oldin. Ro'yxatdan chiqqani o'xshashlari bilan o'chadi. */
export function own(db: MarketDb, products: Iterable<number>, at = new Date()): void {
  db.transaction(() => {
    const now = at.toISOString();
    const put = db.prepare("INSERT INTO owns (product, rank, asked_at) VALUES (?, ?, ?) ON CONFLICT (product) DO UPDATE SET rank = excluded.rank, asked_at = excluded.asked_at");
    [...new Set(products)].forEach((p, i) => put.run(p, i, now));
    db.prepare("DELETE FROM owns WHERE asked_at < ?").run(now);
  })();
}
/** Ilova qidiriladigan nomlarni shu yerga yozadi. Egasi kimligi yozilmaydi. */
export function want(db: MarketDb, titles: Iterable<string>, at = new Date()): void {
  const put = db.prepare("INSERT INTO wants (title, asked_at) VALUES (?, ?) ON CONFLICT (title) DO UPDATE SET asked_at = excluded.asked_at WHERE wants.asked_at < ?");
  const old = new Date(at.getTime() - 12 * HOUR).toISOString();
  db.transaction(() => { for (const t of new Set([...titles].map((x) => x.trim().slice(0, 200)).filter((x) => x.length >= 4))) put.run(t, at.toISOString(), old); })();
}
