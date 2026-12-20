import { advisedPrice } from "@/core/advice";
import { judge } from "@/core/portfolio";
import type { Db } from "@/db";
import { ownerRepo, type AlertKind, type Product, type Shop, type User } from "@/db/repo";
import { needsRotation, seal, unseal } from "@/server/crypto";
import { resolveInputs } from "@/server/inputs";
import { oldPriceOf } from "@/server/board";
import { log } from "@/server/log";
import { kinReader, worthReader } from "@/server/kin";
import { adviceFor } from "@/server/watch";
import { categories, tashkentDay } from "@/tariffs";
import { createUzumReader, UzumError, type UzumReader } from "@/uzum/client";
import type { UzumProduct, UzumSoldSku } from "@/uzum/schema";
import { litresIn, percentToBp, promoOf, saleFacts, starsOf, type SaleFacts } from "@/uzum/facts";

export const keyContext = (userId: number, externalShopId: number) => `uzum:${userId}:${externalShopId}`;

let leafNames: Map<string, ReturnType<typeof categories>> | null = null;
const leaf = (s: string) => s.toLowerCase().replaceAll("ё", "е").replace(/[\s\u00A0]+/g, " ").trim();
/**
 * Uzum toifa nomini beradi. Bir xil nomli toifalar bo'lsa, komissiyasi ham mos kelgani olinadi.
 * Baribir bittadan ko'p qolsa, taxmin qilmaymiz.
 */
export function categoryByName(name: string | null, commission: number | null = null): number | null {
  if (!name) return null;
  leafNames ??= Map.groupBy(categories(), (c) => leaf(c.path.at(-1)!));
  const all = leafNames.get(leaf(name)) ?? [];
  const fit = all.length > 1 && commission !== null ? all.filter((c) => Object.values(c.rates).includes(commission)) : all;
  return fit.length === 1 ? fit[0]!.id : null;
}

export interface SyncResult {
  /** gone: o'qish paytida do'kon uzilgan yoki kalit almashgan, hech narsa yozilmadi. */
  status: Shop["status"] | "gone";
  products: number;
  alerts: number;
}

class ShopGone extends Error {}

const DAY = 86_400_000;
const SALES_DAYS = 60;
/**
 * Sotuvni kunlarga bo'lib o'qiydi: kechadan orqaga, bir safarda ko'pi bilan 5 kun, birinchi oy to'lguncha 10 kun.
 * Shunda 60 kunlik tarix bir necha soatda yig'iladi va Uzumga birdan ko'p so'rov ketmaydi.
 * Oxirgi 3 kun kuniga bir marta qayta o'qiladi: buyurtma kechroq rasmiylashishi mumkin.
 */
async function dailySales(db: Db, shopId: number, reader: UzumReader, externalId: number, now: Date): Promise<{ day: string; sold: Map<number, SaleFacts> }[]> {
  const read = new Map((db.prepare("SELECT day, read_at FROM sales_read WHERE shop_id = ?").all(shopId) as { day: string; read_at: string }[]).map((r) => [r.day, r.read_at]));
  const wanted: string[] = [];
  const most = read.size < SALES_DAYS / 2 ? 10 : 5;
  for (let back = 1; back <= SALES_DAYS && wanted.length < most; back++) {
    const day = tashkentDay(new Date(now.getTime() - back * DAY));
    const at = read.get(day);
    if (!at || (back <= 3 && now.getTime() - Date.parse(at) > 20 * 3_600_000)) wanted.push(day);
  }
  const out: { day: string; sold: Map<number, SaleFacts> }[] = [];
  for (const day of wanted) {
    const start = new Date(`${day}T00:00:00+05:00`);
    try {
      const list = await reader.sales(externalId, start, new Date(start.getTime() + DAY - 1));
      out.push({ day, sold: new Map(list.map((s) => [s.skuId, saleFacts(s)])) });
    } catch (e) {
      // Kunlik sotuv qo'shimcha ma'lumot: ochilmasa, narxlar baribir yoziladi.
      if (e instanceof UzumError && e.kind !== "bad_key") break;
      throw e;
    }
  }
  return out;
}

interface Job {
  /** Tovarlar ro'yxati. Birinchi marta ulangan do'konda darhol yoziladi: egasi sotuvlar o'qilguncha bo'sh sahifaga qarab turmaydi. */
  goods(): Promise<void>;
  /** Sotuvlar va yakuniy yozuv. */
  rest(): Promise<SyncResult>;
}
/** Bitta do'konni o'qiydi. Qayta ishga tushsa ham natija bir xil: hamma yozuv takrorga chidamli. */
export async function syncShop(db: Db, shop: Shop, options: { reader?: UzumReader; now?: Date } = {}): Promise<SyncResult> {
  const job = syncJob(db, shop, options);
  await job.goods();
  return job.rest();
}
function syncJob(db: Db, shop: Shop, options: { reader?: UzumReader; now?: Date }): Job {
  const now = options.now ?? new Date();
  const at = now.toISOString();
  let started = Date.now();
  let cipher = shop.key_cipher;
  if (cipher === null) return { goods: async () => {}, rest: async () => ({ status: shop.status, products: 0, alerts: 0 }) };
  const first = shop.synced_at === null;
  let reader = options.reader, products: UzumProduct[] = [], failed: unknown = null;
  /** Uzum javobini kutgan paytda do'kon uzilgan bo'lishi mumkin. Har yozuvdan oldin shu tekshiriladi. */
  const still = () =>
    db.prepare("SELECT 1 FROM shops WHERE id = ? AND user_id = ? AND external_id = ? AND key_cipher = ?").get(shop.id, shop.user_id, shop.external_id, cipher) !== undefined;
  const finish = (status: Shop["status"], products = 0, alerts = 0): SyncResult => {
    if (!still()) throw new ShopGone();
    db.prepare("UPDATE shops SET status = ?, tried_at = ?, synced_at = CASE WHEN ? = 'ok' THEN ? ELSE synced_at END WHERE id = ?").run(status, at, status, at, shop.id);
    log("sync", { shop: shop.id, status, count: products, ms: Date.now() - started });
    return { status, products, alerts };
  };

  const open = (): UzumReader => {
    if (!still()) throw new ShopGone();
    const context = keyContext(shop.user_id, shop.external_id);
    if (!reader) {
      const key = unseal(cipher!, context);
      if (needsRotation(cipher!)) {
        const fresh = seal(key, context);
        db.prepare("UPDATE shops SET key_cipher = ? WHERE id = ? AND key_cipher = ?").run(fresh, shop.id, cipher);
        cipher = fresh;
      }
      reader = createUzumReader(key);
    }
    return reader;
  };
  /** `sales` null: sotuvlar hali o'qilmagan yoki ochilmadi, soni "noma'lum" bo'lib turadi. */
  const write = (sales: UzumSoldSku[] | null, days: { day: string; sold: Map<number, SaleFacts> }[]): number => {
    const facts = new Map((sales ?? []).map((s) => [s.skuId, saleFacts(s)]));
    const upsert = db.prepare(/* sql */ `
      INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, variant, category_name, category_id, price, stock,
        uzum_cost, uzum_commission, uzum_litres, fact_commission, fact_logistics, fact_returns, sold30, promo_price, promo_name, promo_until, promo_in, active, seen_at, sold_all, returned_all, rating)
      VALUES (@shop, 'uzum', @product, @sku, @title, @variant, @categoryName, @categoryId, @price, @stock,
        @uzumCost, @uzumCommission, @litres, @factCommission, @factLogistics, @factReturns, @sold30, @promoPrice, @promoName, @promoUntil, @promoIn, @active, @at, @soldAll, @returnedAll, @rating)
      ON CONFLICT (shop_id, external_sku) DO UPDATE SET
        title = excluded.title, variant = excluded.variant, category_name = excluded.category_name,
        category_id = coalesce(products.category_id, excluded.category_id), price = excluded.price, stock = excluded.stock,
        uzum_cost = coalesce(excluded.uzum_cost, products.uzum_cost), uzum_commission = excluded.uzum_commission, uzum_litres = excluded.uzum_litres,
        promo_price = excluded.promo_price, promo_name = excluded.promo_name, promo_until = excluded.promo_until, promo_in = excluded.promo_in,
        fact_commission = coalesce(excluded.fact_commission, products.fact_commission),
        fact_logistics = coalesce(excluded.fact_logistics, products.fact_logistics),
        fact_returns = coalesce(excluded.fact_returns, products.fact_returns),
        sold30 = excluded.sold30, active = excluded.active, seen_at = excluded.seen_at,
        sold_all = excluded.sold_all, returned_all = excluded.returned_all, rating = excluded.rating
      RETURNING id`);
    const point = db.prepare(/* sql */ `
      INSERT INTO price_days (product_id, day, low, high, last, stock) VALUES (@id, @day, @price, @price, @price, @stock)
      ON CONFLICT (product_id, day) DO UPDATE SET low = min(low, @price), high = max(high, @price), last = @price,
        stock = CASE WHEN stock IS NULL THEN @stock WHEN @stock IS NULL THEN stock ELSE max(stock, @stock) END`);
    const moved = db.prepare("INSERT INTO price_changes (product_id, was, price, advised, day, at) VALUES (?, ?, ?, ?, ?, ?)");
    const soldOn = db.prepare("INSERT INTO sales_days (product_id, day, sold, price) VALUES (?, ?, ?, ?) ON CONFLICT (product_id, day) DO UPDATE SET sold = excluded.sold, price = coalesce(excluded.price, price)");
    const dayRead = db.prepare("INSERT INTO sales_read (shop_id, day, read_at) VALUES (?, ?, ?) ON CONFLICT (shop_id, day) DO UPDATE SET read_at = excluded.read_at");

    let count = 0;
    db.transaction(() => {
      if (!still()) throw new ShopGone();
      const repo = ownerRepo(db, shop.user_id);
      const user = repo.user()!;
      const mine = repo.products(), worthAt = worthReader(mine, kinReader(mine, now));
      const before = new Map(mine.filter((p) => p.shop_id === shop.id).map((p): [number, Product] => [p.external_sku, p]));
      const today = tashkentDay(now);
      db.prepare("UPDATE products SET active = 0 WHERE shop_id = ?").run(shop.id);
      for (const p of products) {
        if (p.status?.value === "ARCHIVED") continue;
        for (const s of p.skuList) {
          if (s.price === null || s.price <= 0 || s.archived) continue;
          const f = facts.get(s.skuId);
          const shipped = f ? f.sold + f.returned : 0;
          const stock = s.quantityActive === null && s.quantityFbs === null ? null : (s.quantityActive ?? 0) + (s.quantityFbs ?? 0);
          const old = before.get(s.skuId);
          // Haqiqiy do'konda turlarning ko'pi tugagan bo'ladi. Ular ro'yxatni to'ldirmaydi, lekin qayta sotuvga chiqsa tannarxi joyida turadi.
          const live = !s.blocked && (stock === null || stock > 0 || (sales === null ? !first && old !== undefined : (f?.sold ?? 0) > 0));
          const promo = live ? promoOf(s, now) : null;
          // Narxni egasi o'zgartirgan. O'sha paytdagi tavsiya bilan birga yozib qo'yamiz: keyin natijasini ko'rsatamiz.
          if (live && old && old.price !== s.price) moved.run(old.id, old.price, s.price, advisedPrice(adviceFor(user, old, repo.rivals(old.id), repo.changes(20, old.id), now, worthAt(old))), today, at);
          const { id } = upsert.get({
            shop: shop.id, product: p.productId, sku: s.skuId,
            title: (p.title ?? s.skuFullTitle ?? s.skuTitle ?? `SKU ${s.skuId}`).slice(0, 300),
            variant: (s.characteristics ?? s.skuTitle)?.slice(0, 200) ?? null,
            categoryName: p.category, categoryId: categoryByName(p.category, percentToBp(s.commission ?? p.commission)), price: s.price,
            stock,
            // Xarid narxi tovar ro'yxatida ko'pincha bo'sh, sotuv hisobotida esa bor.
            uzumCost: s.purchasePrice || f?.cost || null, litres: litresIn(s.skuDimension), uzumCommission: percentToBp(s.commission ?? p.commission),
            factCommission: f?.commission ?? null, factLogistics: f?.logistics ?? null,
            // 20 tadan kam jo'natmada qaytish ulushi tasodifga bog'liq, taxmin ishonchliroq.
            factReturns: f && shipped >= 20 ? Math.min(9_000, Math.round((f.returned * 10_000) / shipped)) : null,
            sold30: sales === null ? null : (f?.sold ?? 0),
            promoPrice: promo?.price ?? null, promoName: promo?.name ?? null, promoUntil: promo?.until ?? null, promoIn: promo?.joined ? 1 : 0,
            active: live ? 1 : 2, at, soldAll: s.quantitySold, returnedAll: s.quantityReturned, rating: starsOf(p.rating),
          }) as { id: number };
          if (!live) continue;
          point.run({ id, day: today, price: s.price, stock });
          for (const d of days) {
            const f = d.sold.get(s.skuId);
            if (f) soldOn.run(id, d.day, f.sold, f.price);
          }
          count++;
        }
      }
      for (const d of days) dayRead.run(shop.id, d.day, at);
      const yearAgo = tashkentDay(new Date(now.getTime() - 400 * DAY));
      for (const table of ["price_days", "sales_days", "sales_read", "rival_days"]) db.prepare(`DELETE FROM ${table} WHERE day < ?`).run(yearAgo);
    })();
    return count;
  };
  const fail = (e: unknown): SyncResult => {
    if (e instanceof ShopGone || !still()) return { status: "gone", products: 0, alerts: 0 };
    const status = e instanceof UzumError ? e.kind : "unavailable";
    if (!(e instanceof UzumError)) log("sync_failed", { shop: shop.id, kind: e instanceof Error ? e.name : "unknown" });
    if (status === "bad_key" && shop.status !== "bad_key") addAlert(db, { user_id: shop.user_id, shop_id: shop.id, kind: "sync", created_at: at });
    return finish(status);
  };
  return {
    async goods() {
      try {
        products = await open().products(shop.external_id);
        if (first) log("goods", { shop: shop.id, count: write(null, []), ms: Date.now() - started });
      } catch (e) {
        failed = e ?? new Error("goods");
      }
    },
    async rest() {
      try {
        if (failed !== null) throw failed;
        if (first) started = Date.now();
        const from = new Date(now.getTime() - 30 * DAY);
        // Sotuvlar ochilmasa ham narxlar yangilanadi: sotuv soni shunchaki "noma'lum" bo'lib qoladi.
        const sales = await open().sales(shop.external_id, from, now).catch((e: unknown) => {
          if (e instanceof UzumError && e.kind !== "bad_key") return null;
          throw e;
        });
        const days = await dailySales(db, shop.id, open(), shop.external_id, now);
        const count = write(sales, days);
        return finish("ok", count, raiseAlerts(db, shop, at));
      } catch (e) {
        return fail(e);
      }
    },
  };
}

function addAlert(db: Db, a: { user_id: number; shop_id: number; kind: AlertKind; created_at: string; product_id?: number; price?: number; floor?: number | null; profit?: number; lowest?: number | null }) {
  db.prepare(
    "INSERT INTO alerts (user_id, shop_id, product_id, kind, price, floor, profit, lowest, created_at) VALUES (@user_id, @shop_id, @product_id, @kind, @price, @floor, @profit, @lowest, @created_at)",
  ).run({ product_id: null, price: null, floor: null, profit: null, lowest: null, ...a });
}

const reading = new Set<number>();
let urgent = 0;
/** Kimdir hozir do'kon ulayapti: navbatdagi o'qish unga yo'l beradi. Bitta kalit sekundiga bitta so'rov qiladi. */
export const connecting = () => urgent > 0;
/**
 * Navbatdagi o'qish. Do'kon ulanganda ham, har daqiqadagi navbat ham shu yerdan o'tadi: bitta do'kon bir vaqtda ikki marta
 * o'qilmaydi va `since` dan keyin o'qilgani qayta so'ralmaydi. Uzumga ortiqcha so'rov ketmaydi.
 */
export async function readShop(db: Db, userId: number, id: number, since: Date, options: { reader?: UzumReader } = {}): Promise<SyncResult | null> {
  return (await readShops(db, userId, [id], since, options))[0] ?? null;
}
/** Bir nechta do'kon: avval hammasining tovarlari, keyin navbat bilan sotuvlari. Shunda ulangan odam tovarlarini bir necha soniyada ko'radi. */
export async function readShops(db: Db, userId: number, ids: number[], since: Date, options: { reader?: UzumReader } = {}): Promise<SyncResult[]> {
  const mine = ids.flatMap((id) => {
    // Navbat kutguncha do'kon uzilgan bo'lishi mumkin: o'chirilgan kalit bilan so'rov ketmasin.
    const shop = ownerRepo(db, userId).shop(id);
    if (!shop || reading.has(id) || (shop.status !== "new" && shop.tried_at !== null && shop.tried_at >= since.toISOString())) return [];
    reading.add(id);
    return [{ id, job: syncJob(db, shop, options) }];
  });
  const out: SyncResult[] = [];
  try {
    for (const { job } of mine) await job.goods();
    for (const { id, job } of mine) {
      out.push(await job.rest());
      reading.delete(id);
    }
    return out;
  } finally {
    for (const { id } of mine) reading.delete(id);
  }
}
/** Hozirgina ulangan do'konlar. */
export async function readFirst(db: Db, userId: number, ids: number[], options: { reader?: UzumReader } = {}): Promise<SyncResult[]> {
  urgent++;
  try {
    return await readShops(db, userId, ids, new Date(), options);
  } finally {
    urgent--;
  }
}

/** Holat yomonlashgan paytda bir marta xabar beradi. Holat o'zgarmasa, qayta-qayta bezovta qilmaydi. */
export function raiseAlerts(db: Db, shop: Pick<Shop, "id" | "user_id">, at: string, silent = false): number {
  const repo = ownerRepo(db, shop.user_id);
  const user = repo.user() as User;
  let raised = 0;
  // Bitta tovarning o'nlab turi bo'lishi mumkin: bir xil xabar bir marta boradi.
  const told = new Set<string>();
  const first = (p: Product, kind: AlertKind) => {
    const key = `${p.external_product}:${kind}`;
    return !told.has(key) && told.add(key) !== undefined;
  };
  for (const p of repo.products().filter((x) => x.shop_id === shop.id)) {
    const j = judge({ id: String(p.id), price: p.price, inputs: resolveInputs(p, user).inputs, sold30: p.sold30 });
    const old = oldPriceOf(p, repo.history(p.id));
    const state = `${j.state}${old.status === "too_high" ? "+old" : ""}`;
    if (state === p.state) continue;
    // Egasi raqamni o'zi kiritganda natija ekranda turibdi, xabar kerak emas.
    if (silent || p.muted) {
      db.prepare("UPDATE products SET state = ? WHERE id = ?").run(state, p.id);
      continue;
    }
    const [was, wasOld] = (p.state ?? "").split("+");
    if (((j.state === "loss" && was !== "loss") || (j.state === "attention" && was !== "attention" && was !== "loss")) && first(p, j.state)) {
      addAlert(db, { user_id: shop.user_id, shop_id: shop.id, product_id: p.id, kind: j.state, price: p.price, floor: j.floor, profit: j.result!.profit, created_at: at });
      raised++;
    }
    if (old.status === "too_high" && !wasOld && first(p, "old_price")) {
      addAlert(db, { user_id: shop.user_id, shop_id: shop.id, product_id: p.id, kind: "old_price", price: p.old_price!, lowest: old.lowest, created_at: at });
      raised++;
    }
    db.prepare("UPDATE products SET state = ? WHERE id = ?").run(state, p.id);
  }
  return raised;
}

const HOUR = 3_600_000;
/** Har soatda. Uzum "ko'p so'radingiz" desa, 6 soat kutiladi; kalit noto'g'ri bo'lsa, egasi yangilaguncha to'xtaydi. */
export function dueShops(db: Db, now = Date.now()): Shop[] {
  const ago = (hours: number) => new Date(now - hours * HOUR).toISOString();
  return db
    .prepare("SELECT * FROM shops WHERE key_cipher IS NOT NULL AND status != 'bad_key' AND (tried_at IS NULL OR tried_at < CASE status WHEN 'rate_limited' THEN ? ELSE ? END) ORDER BY coalesce(tried_at, '') LIMIT 20")
    .all(ago(6), ago(1)) as Shop[];
}
