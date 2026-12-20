import type { PlanId } from "@/core/plans";
import type { RivalPrice, Rule } from "@/core/advice";
import type { Bp, Som } from "@/core/money";
import type { Market } from "@/core/market";
import type { PayoutKey, TaxRegime } from "@/tariffs";
import { tashkentDay } from "@/tariffs";
import { scrub, type Db } from "./index";

export type Lang = "uz" | "uzc" | "ru";
export type ShopStatus = "new" | "ok" | "bad_key" | "rate_limited" | "unavailable" | "changed";
export type AlertKind = "loss" | "attention" | "old_price" | "sync" | "rival" | "rival_floor" | "rival_sharp";
/** hand: odam yozgan. page: odam brauzerida ochgan Uzum sahifasidan. service: ulangan ma'lumot xizmatidan. */
export type RivalSource = "hand" | "page" | "service" | "market";

export interface User {
  id: number;
  telegram_id: number | null;
  lang: Lang;
  tax_regime: TaxRegime;
  ads: Bp;
  returns: Bp;
  payout: PayoutKey;
  margin: Bp;
  notify: number;
  /** Telegram'dagi ism: qaysi akkauntga kirilgani ko'rinib turishi uchun. */
  name: string | null;
  /** 1: ogohlantirishlar kuniga bitta xabarda. */
  digest: number;
  /** Tinch soatlar, Toshkent vaqti. Ikkisi teng bo'lsa, tinch soat yo'q. */
  /** Raqobatchi narxi kamida shuncha tushsa xabar beriladi (bp). */
  step: number;
  quiet_from: number;
  quiet_to: number;
  /** 1: Telegram orqali kirmagan. */
  guest?: number;
  /** Tanlab qo'ygan paketi. */
  plan?: PlanId | null;
}
export interface Shop {
  id: number;
  user_id: number;
  marketplace: Market;
  external_id: number;
  name: string;
  /** Faqat Uzumda bo'ladi. null: tovarlarini egasi qo'lda yoki jadvaldan kiritadi. */
  key_cipher: string | null;
  /** Jadvaldan kelgan do'konda egasi aytgan shartlar. */
  commission: Bp | null;
  delivery: Som | null;
  status: ShopStatus;
  synced_at: string | null;
  tried_at: string | null;
}
export interface Product {
  id: number;
  shop_id: number;
  marketplace: Market;
  external_product: number;
  external_sku: number;
  /** Jadvaldagi artikul. */
  code: string | null;
  title: string;
  variant: string | null;
  category_name: string | null;
  category_id: number | null;
  litres: number | null;
  price: Som;
  stock: number | null;
  uzum_cost: Som | null;
  uzum_commission: Bp | null;
  fact_commission: Bp | null;
  fact_logistics: Som | null;
  /** Kabinetdagi o'lchamdan, litr. 0: o'lcham kiritilmagan. */
  uzum_litres: number | null;
  own_commission: Bp | null;
  own_logistics: Som | null;
  shop_commission: Bp | null;
  shop_delivery: Som | null;
  promo_price: Som | null;
  promo_name: string | null;
  promo_until: string | null;
  /** 1: tovar hozir aksiyada qatnashyapti. */
  promo_in: number;
  fact_returns: Bp | null;
  sold30: number | null;
  /** Uzum shu tovarda ko'rsatadigan jami sotuv, qaytgani va reytingi (48 = 4,8). Kalitsiz do'konda yo'q. */
  sold_all?: number | null;
  returned_all?: number | null;
  rating?: number | null;
  old_price: Som | null;
  discount_start: string | null;
  state: string | null;
  /** 1: sotuvda. 0: kabinetda yo'q yoki arxivda. 2: tugagan va 30 kunda sotilmagan, ro'yxatda ko'rinmaydi. */
  active: number;
  /** 1: bu tovar haqida xabar berilmaydi. */
  muted: number;
  rule: Rule;
  seen_at: string;
  /** Egasi kiritgan oxirgi tannarx. */
  cost: Som | null;
  cost_at: string | null;
  /** 1: do'konning kaliti yo'q, narxni ham egasi yozadi. */
  by_hand?: number;
  /** Qo'lda yozilgan tovarning Uzumdagi sahifasi raqami, egasi havolasini bergan bo'lsa. */
  page?: number | null;
}
export interface PriceDay {
  day: string;
  low: Som;
  high: Som;
  last: Som;
  /** Kun davomida eng ko'p qoldiq; noma'lum bo'lsa null. */
  stock?: number | null;
}
export interface Rival extends Omit<RivalPrice, "in_stock"> {
  id: number;
  product_id: number;
  external_product: number | null;
  external_sku: number | null;
  title: string;
  seller: string | null;
  url: string | null;
  in_stock: number;
  source: RivalSource;
}
export interface PriceChange {
  id: number;
  product_id: number;
  was: Som;
  price: Som;
  /** O'zgarishdan oldin turgan tavsiya. */
  advised: Som | null;
  day: string;
  at: string;
}
export interface SalesDay {
  product_id: number;
  day: string;
  sold: number;
  /** Shu kungi haqiqiy sotuv narxi; aniq bo'lmasa null. */
  price: Som | null;
}
export interface Alert {
  id: number;
  user_id: number;
  product_id: number | null;
  shop_id: number | null;
  kind: AlertKind;
  price: Som | null;
  floor: Som | null;
  profit: Som | null;
  lowest: Som | null;
  /** Raqobatchining oldingi va hozirgi narxi, shunga qarab tavsiya. */
  was: Som | null;
  rival: Som | null;
  advice: Som | null;
  created_at: string;
  sent_at: string | null;
  seen_at: string | null;
  title: string | null;
  variant: string | null;
}

export interface ShopTerms {
  commission: Bp | null;
  delivery: Som | null;
}

const WITH_COST = /* sql */ `
  SELECT p.*, c.cost, c.created_at AS cost_at, s.commission AS shop_commission, s.delivery AS shop_delivery, s.key_cipher IS NULL AS by_hand FROM products p
  JOIN shops s ON s.id = p.shop_id
  LEFT JOIN costs c ON c.id = (SELECT id FROM costs WHERE product_id = p.id ORDER BY id DESC LIMIT 1)`;

const RIVALS = "SELECT r.* FROM rivals r JOIN products p ON p.id = r.product_id JOIN shops s ON s.id = p.shop_id";
export const RIVALS_MAX = 10;
export const VIEWS_MAX = 30;
export interface SavedView { id: number; name: string; path: string }
const rivalDay = (db: Db, id: number, price: Som, at: string) =>
  void db
    .prepare("INSERT INTO rival_days (rival_id, day, low, high, last) VALUES (@id, @day, @price, @price, @price) ON CONFLICT (rival_id, day) DO UPDATE SET low = min(low, @price), high = max(high, @price), last = @price")
    .run({ id, price, day: tashkentDay(new Date(at)) });

/**
 * Foydalanuvchi ma'lumotiga yagona kirish yo'li.
 * Obyekt bitta foydalanuvchiga bog'lanadi va har so'rov `user_id` bilan cheklanadi:
 * boshqa sotuvchining raqamini bilgan odam ham uning ma'lumotini ko'ra olmaydi.
 */
/** Tannarxiga endi ishonilmaydigan tovarning eski "zarar" xabari: u o'sha songa suyangan edi, shuning uchun ko'rsatilmaydi ham, yuborilmaydi ham. */
export const STANDS = "NOT (a.kind IN ('loss', 'attention') AND coalesce(p.state, '') LIKE 'unknown%')";

export function ownerRepo(db: Db, userId: number, now = () => new Date().toISOString()) {
  const owns = (productId: number) =>
    db.prepare("SELECT 1 FROM products p JOIN shops s ON s.id = p.shop_id WHERE p.id = ? AND s.user_id = ?").get(productId, userId) !== undefined;

  return {
    user: () => db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as User | undefined,
    updateSettings(v: Partial<Pick<User, "lang" | "tax_regime" | "ads" | "returns" | "payout" | "margin" | "notify" | "digest" | "step" | "quiet_from" | "quiet_to">>) {
      const allowed = ["lang", "tax_regime", "ads", "returns", "payout", "margin", "notify", "digest", "step", "quiet_from", "quiet_to"] as const;
      const keys = allowed.filter((k) => v[k] !== undefined);
      if (keys.length === 0) return;
      db.prepare(`UPDATE users SET ${keys.map((k) => `${k} = @${k}`).join(", ")} WHERE id = @id`).run({ ...v, id: userId });
    },
    setPlan: (plan: PlanId) => void db.prepare("UPDATE users SET plan = ?, plan_at = ? WHERE id = ?").run(plan, new Date().toISOString(), userId),
    /** Sotuvdagi tovarlar soni, turlari bitta sanaladi. */
    goodsCount: () => db.prepare("SELECT count(*) FROM (SELECT DISTINCT p.shop_id, p.external_product FROM products p JOIN shops s ON s.id = p.shop_id WHERE s.user_id = ? AND p.active = 1)").pluck().get(userId) as number,
    shops: () => db.prepare("SELECT * FROM shops WHERE user_id = ? ORDER BY id").all(userId) as Shop[],
    shop: (id: number) => db.prepare("SELECT * FROM shops WHERE id = ? AND user_id = ?").get(id, userId) as Shop | undefined,
    saveShop(externalId: number, name: string, keyCipher: string): number {
      const row = db
        .prepare(
          `INSERT INTO shops (user_id, marketplace, external_id, name, key_cipher, created_at) VALUES (?, 'uzum', ?, ?, ?, ?)
           ON CONFLICT (user_id, marketplace, external_id) DO UPDATE SET key_cipher = excluded.key_cipher, name = excluded.name, status = 'new'
           RETURNING id`,
        )
        .get(userId, externalId, name, keyCipher, now()) as { id: number };
      return row.id;
    },
    /** Do'konni uzish: kalit, tovarlar, tannarx, tarix va ogohlantirishlar birga o'chadi. */
    removeShop(id: number): boolean {
      const gone = db.prepare("DELETE FROM shops WHERE id = ? AND user_id = ?").run(id, userId).changes > 0;
      scrub(db);
      return gone;
    },
    /** Akkaunt va botdagi suhbat holati (unda oxirgi tannarx turadi) birga o'chadi. */
    removeEverything(): boolean {
      const gone = db.transaction(() => {
        db.prepare("DELETE FROM chats WHERE chat_id = (SELECT telegram_id FROM users WHERE id = ?)").run(userId);
        return db.prepare("DELETE FROM users WHERE id = ?").run(userId).changes > 0;
      })();
      scrub(db);
      return gone;
    },
    /** Jadvaldan kelgan do'kon. Kalit yo'q, shartlarni egasi aytadi. */
    addTableShop(v: { marketplace: Market; name: string } & ShopTerms): number {
      // Raqam manfiy: Uzumdagi haqiqiy do'kon raqami bilan hech qachon to'qnashmaydi.
      const next = (db.prepare("SELECT min(coalesce(min(external_id), 0), 0) - 1 n FROM shops WHERE user_id = ? AND marketplace = ?").get(userId, v.marketplace) as { n: number }).n;
      return Number(
        db
          .prepare("INSERT INTO shops (user_id, marketplace, external_id, name, commission, delivery, created_at) VALUES (@user, @marketplace, @next, @name, @commission, @delivery, @at)")
          .run({ ...v, user: userId, next, at: now() }).lastInsertRowid,
      );
    },
    setTerms: (shopId: number, v: ShopTerms) =>
      db.prepare("UPDATE shops SET commission = @commission, delivery = @delivery WHERE id = @id AND user_id = @user AND key_cipher IS NULL").run({ ...v, id: shopId, user: userId }).changes > 0,
    /** Omborda tugagan va 30 kunda sotilmagan turlar soni. */
    resting: () => (db.prepare("SELECT count(*) n FROM products p JOIN shops s ON s.id = p.shop_id WHERE s.user_id = ? AND p.active = 2").get(userId) as { n: number }).n,
    /** Shu tovarning sotuvdagi hamma turi, o'zi bilan birga. */
    variants: (productId: number) =>
      db.prepare(`${WITH_COST} JOIN products me ON me.id = ? WHERE s.user_id = ? AND p.shop_id = me.shop_id AND p.external_product = me.external_product AND p.active = 1 ORDER BY p.id`).all(productId, userId) as Product[],
    muteProduct: (productId: number, muted: boolean) => owns(productId) && db.prepare("UPDATE products SET muted = ? WHERE id = ?").run(muted ? 1 : 0, productId).changes > 0,
    products: () => db.prepare(`${WITH_COST} WHERE s.user_id = ? AND p.active = 1 ORDER BY p.id`).all(userId) as Product[],
    product: (id: number) => db.prepare(`${WITH_COST} WHERE p.id = ? AND s.user_id = ?`).get(id, userId) as Product | undefined,
    /** Qo'lda kiritilgan tovar. Kalitli do'kondagisi Uzumdan qaytib kelaveradi, shuning uchun u o'chirilmaydi. */
    dropProduct: (id: number) =>
      db.prepare("DELETE FROM products WHERE id = ? AND shop_id IN (SELECT id FROM shops WHERE user_id = ? AND key_cipher IS NULL)").run(id, userId).changes > 0,
    setCost(productId: number, cost: Som, source: "hand" | "file"): boolean {
      if (!owns(productId)) return false;
      db.prepare("INSERT INTO costs (product_id, cost, source, created_at) VALUES (?, ?, ?, ?)").run(productId, cost, source, now());
      return true;
    },
    describeProduct(productId: number, v: { litres?: number | null; category_id?: number | null; old_price?: Som | null; discount_start?: string | null; page?: number | null }): boolean {
      if (!owns(productId)) return false;
      const keys = (["litres", "category_id", "old_price", "discount_start", "page"] as const).filter((k) => v[k] !== undefined);
      if (keys.length > 0) db.prepare(`UPDATE products SET ${keys.map((k) => `${k} = @${k}`).join(", ")} WHERE id = @id`).run({ ...v, id: productId });
      return true;
    },
    history: (productId: number, days = 60): PriceDay[] =>
      owns(productId)
        ? (db.prepare("SELECT day, low, high, last, stock FROM price_days WHERE product_id = ? ORDER BY day DESC LIMIT ?").all(productId, days) as PriceDay[]).reverse()
        : [],
    setRule: (productId: number, rule: Rule) => owns(productId) && db.prepare("UPDATE products SET rule = ? WHERE id = ?").run(rule, productId).changes > 0,

    rivals: (productId?: number) =>
      db
        .prepare(`${RIVALS} WHERE s.user_id = ? ${productId === undefined ? "" : "AND r.product_id = ?"} ORDER BY r.price, r.id`)
        .all(...(productId === undefined ? [userId] : [userId, productId])) as Rival[],
    rival: (id: number) => db.prepare(`${RIVALS} WHERE r.id = ? AND s.user_id = ?`).get(id, userId) as Rival | undefined,
    /** Yangi raqobatchi. Bir tovarga 10 tagacha. Shu Uzum tovari allaqachon bo'lsa, o'shaning o'zi qaytadi. */
    addRival(productId: number, v: { external_product: number | null; external_sku: number | null; url: string | null; title: string; seller: string | null; price: Som; in_stock: boolean; source: RivalSource }): number | null {
      if (!owns(productId)) return null;
      return db.transaction(() => {
        const same = v.external_product === null && v.url === null ? undefined : (db.prepare("SELECT id FROM rivals WHERE product_id = @productId AND external_product IS @external_product AND external_sku IS @external_sku AND (external_product IS NOT NULL OR url = @url)").get({ productId, external_product: v.external_product, external_sku: v.external_sku, url: v.url }) as { id: number } | undefined);
        if (same) {
          this.seeRival(same.id, v);
          return same.id;
        }
        if ((db.prepare("SELECT count(*) n FROM rivals WHERE product_id = ?").get(productId) as { n: number }).n >= RIVALS_MAX) return null;
        const id = Number(
          db
            .prepare("INSERT INTO rivals (product_id, external_product, external_sku, url, title, seller, price, in_stock, source, seen_at, created_at) VALUES (@p, @external_product, @external_sku, @url, @title, @seller, @price, @in_stock, @source, @at, @at)")
            .run({ ...v, in_stock: v.in_stock ? 1 : 0, p: productId, at: now() }).lastInsertRowid,
        );
        rivalDay(db, id, v.price, now());
        return id;
      })();
    },
    /** Raqobatchining yangi ko'rilgan narxi. Qaytadi: narx o'zgargan bo'lsa, oldingisi. */
    seeRival(id: number, v: { price: Som; in_stock: boolean; source: RivalSource; title?: string; seller?: string | null }): { was: Som } | null {
      const r = this.rival(id);
      if (!r) return null;
      const at = now();
      const changed = r.price !== v.price;
      db.transaction(() => {
        db.prepare(
          `UPDATE rivals SET price = @price, in_stock = @in_stock, source = @source, seen_at = @at, title = coalesce(@title, title), seller = coalesce(@seller, seller)
           ${changed ? ", prev = @was, changed_at = @at" : ""} WHERE id = @id`,
        ).run({ price: v.price, in_stock: v.in_stock ? 1 : 0, source: v.source, title: v.title ?? null, seller: v.seller ?? null, id, at, ...(changed && { was: r.price }) });
        rivalDay(db, id, v.price, at);
      })();
      return changed ? { was: r.price } : null;
    },
    /** Egasi keskin tushgan narxni tekshirib, to'g'ri deb tasdiqladi. */
    trustRival: (id: number) => db.prepare("UPDATE rivals SET prev = NULL WHERE id = ? AND product_id IN (SELECT p.id FROM products p JOIN shops s ON s.id = p.shop_id WHERE s.user_id = ?)").run(id, userId).changes > 0,
    removeRival: (id: number) => db.prepare("DELETE FROM rivals WHERE id = ? AND product_id IN (SELECT p.id FROM products p JOIN shops s ON s.id = p.shop_id WHERE s.user_id = ?)").run(id, userId).changes > 0,
    rivalHistory: (id: number, days = 30) =>
      (db
        .prepare("SELECT d.day, d.low, d.high, d.last FROM rival_days d JOIN rivals r ON r.id = d.rival_id JOIN products p ON p.id = r.product_id JOIN shops s ON s.id = p.shop_id WHERE d.rival_id = ? AND s.user_id = ? ORDER BY d.day DESC LIMIT ?")
        .all(id, userId, days) as PriceDay[]).reverse(),

    /** `live`: faqat kunlik sotuvi o'qiladigan Uzum tovarlari. Jadval qayta yuklanganda yuzlab o'zgarish ularni siqib chiqarmaydi. */
    changes: (limit = 100, productId?: number, live = false) =>
      db
        .prepare(
          `SELECT c.* FROM price_changes c JOIN products p ON p.id = c.product_id JOIN shops s ON s.id = p.shop_id
           WHERE s.user_id = ? ${productId === undefined ? "" : "AND c.product_id = ?"} ${live ? "AND p.marketplace = 'uzum'" : ""} ORDER BY c.id DESC LIMIT ?`,
        )
        .all(...(productId === undefined ? [userId, limit] : [userId, productId, limit])) as PriceChange[],
    /** Kunlik sotuv. Faqat to'liq o'qilgan kunlar; sotuv bo'lmagan kun qator bermaydi. */
    sales: (from: string) =>
      db
        .prepare("SELECT d.product_id, d.day, d.sold, d.price FROM sales_days d JOIN products p ON p.id = d.product_id JOIN shops s ON s.id = p.shop_id WHERE s.user_id = ? AND d.day >= ? ORDER BY d.day")
        .all(userId, from) as SalesDay[],
    salesRead: (from: string) =>
      db.prepare("SELECT r.shop_id, r.day FROM sales_read r JOIN shops s ON s.id = r.shop_id WHERE s.user_id = ? AND r.day >= ? ORDER BY r.day").all(userId, from) as { shop_id: number; day: string }[],

    alerts: (limit = 50) =>
      db
        .prepare(`SELECT a.*, p.title, p.variant FROM alerts a LEFT JOIN products p ON p.id = a.product_id WHERE a.user_id = ? AND ${STANDS} ORDER BY a.id DESC LIMIT ?`)
        .all(userId, limit) as Alert[],
    views: () => db.prepare("SELECT id, name, path FROM views WHERE user_id = ? ORDER BY id").all(userId) as SavedView[],
    /** Shu manzil saqlangan bo'lsa, nomi yangilanadi. null: joy qolmagan. */
    saveView(name: string, path: string): boolean {
      if (db.prepare("UPDATE views SET name = ? WHERE user_id = ? AND path = ?").run(name, userId, path).changes > 0) return true;
      if ((db.prepare("SELECT count(*) n FROM views WHERE user_id = ?").get(userId) as { n: number }).n >= VIEWS_MAX) return false;
      return db.prepare("INSERT INTO views (user_id, name, path, created_at) VALUES (?, ?, ?, ?)").run(userId, name, path, now()).changes > 0;
    },
    dropView: (id: number) => db.prepare("DELETE FROM views WHERE id = ? AND user_id = ?").run(id, userId).changes > 0,
    unseen: () => (db.prepare(`SELECT count(*) n FROM alerts a LEFT JOIN products p ON p.id = a.product_id WHERE a.user_id = ? AND a.seen_at IS NULL AND ${STANDS}`).get(userId) as { n: number }).n,
    markSeen: () => void db.prepare("UPDATE alerts SET seen_at = ? WHERE user_id = ? AND seen_at IS NULL").run(now(), userId),
  };
}
export type OwnerRepo = ReturnType<typeof ownerRepo>;

export function userByTelegram(db: Db, telegramId: number, lang: Lang = "uz", name?: string): User {
  db.prepare("INSERT INTO users (telegram_id, lang, created_at) VALUES (?, ?, ?) ON CONFLICT (telegram_id) DO NOTHING").run(telegramId, lang, new Date().toISOString());
  if (name) db.prepare("UPDATE users SET name = @name WHERE telegram_id = @id AND name IS NOT @name").run({ name: name.slice(0, 64), id: telegramId });
  return db.prepare("SELECT * FROM users WHERE telegram_id = ?").get(telegramId) as User;
}
/** Kirmagan odam. Cheksiz ko'paymasin: to'lib qolsa, null. */
export function createGuest(db: Db, lang: Lang = "uz", most = 5_000): number | null {
  if ((db.prepare("SELECT count(*) n FROM users WHERE guest = 1").get() as { n: number }).n >= most) return null;
  return Number(db.prepare("INSERT INTO users (lang, guest, created_at) VALUES (?, 1, ?)").run(lang, new Date().toISOString()).lastInsertRowid);
}
/** Kirish belgisi tugagan yoki bir kunda hech narsa saqlamagan mehmonlar ma'lumoti bilan o'chadi. */
export function dropOldGuests(db: Db, now = new Date()): number {
  const day = new Date(now.getTime() - 86_400_000).toISOString();
  return db.prepare(
    `DELETE FROM users WHERE guest = 1 AND created_at < @day AND (
       NOT EXISTS (SELECT 1 FROM sessions x WHERE x.user_id = users.id AND x.expires_at > @now) OR NOT EXISTS (SELECT 1 FROM shops s WHERE s.user_id = users.id))`,
  ).run({ day, now: now.toISOString() }).changes;
}
export function createLocalUser(db: Db, lang: Lang = "uz"): number {
  return Number(db.prepare("INSERT INTO users (lang, created_at) VALUES (?, ?)").run(lang, new Date().toISOString()).lastInsertRowid);
}
