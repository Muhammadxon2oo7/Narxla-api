import { advisedPrice } from "@/core/advice";
import type { Db } from "@/db";
import { ownerRepo, type Product } from "@/db/repo";
import { matchKnown, type TableItem } from "@/server/table";
import { kinReader, worthReader } from "@/server/kin";
import { adviceFor } from "@/server/watch";
import { tashkentDay } from "@/tariffs";
import { raiseAlerts } from "./shop";

/**
 * Jadvaldan kelgan tovarlarni do'konga yozadi. Qayta yuklansa, tanish tovar yangilanadi: tarixi va tannarxi joyida qoladi.
 * `replace`: jadvalda yo'q tovarlar ro'yxatdan olinadi. Qaytadi: yozilgan tovarlar raqami.
 */
export function importTable(db: Db, userId: number, shopId: number, items: TableItem[], options: { replace?: boolean; now?: Date } = {}): number[] {
  const now = options.now ?? new Date();
  const at = now.toISOString();
  const day = tashkentDay(now);
  const repo = ownerRepo(db, userId, () => at);
  const shop = repo.shop(shopId);
  if (!shop || shop.key_cipher !== null) return [];
  const ids: number[] = [];
  db.transaction(() => {
    const all = db.prepare("SELECT id, code, title, variant, external_sku, external_product FROM products WHERE shop_id = ?").all(shopId) as Pick<Product, "id" | "code" | "title" | "variant" | "external_sku" | "external_product">[];
    const known = matchKnown(items, all);
    const groups = new Map(all.map((p) => [p.title.toLowerCase(), p.external_product]));
    let next = Math.max(0, ...all.map((p) => Math.max(p.external_sku, p.external_product)));
    const user = repo.user()!;
    if (options.replace) db.prepare("UPDATE products SET active = 0 WHERE shop_id = ?").run(shopId);
    const upsert = db.prepare(/* sql */ `
      INSERT INTO products (shop_id, marketplace, external_product, external_sku, code, title, variant, price, stock, own_commission, own_logistics, sold30, active, seen_at)
      VALUES (@shop, @market, @group, @sku, @code, @title, @variant, @price, @stock, @commission, @delivery, @sold, 1, @at)
      ON CONFLICT (shop_id, external_sku) DO UPDATE SET title = excluded.title, code = coalesce(excluded.code, code), variant = coalesce(excluded.variant, variant), price = excluded.price,
        stock = coalesce(excluded.stock, stock), own_commission = coalesce(excluded.own_commission, own_commission), own_logistics = coalesce(excluded.own_logistics, own_logistics),
        sold30 = coalesce(excluded.sold30, sold30), active = 1, seen_at = excluded.seen_at
      RETURNING id`);
    const point = db.prepare("INSERT INTO price_days (product_id, day, low, high, last, stock) VALUES (@id, @day, @price, @price, @price, @stock) ON CONFLICT (product_id, day) DO UPDATE SET low = min(low, @price), high = max(high, @price), last = @price, stock = coalesce(@stock, stock)");
    const mine = repo.products(), worthAt = worthReader(mine, kinReader(mine, now));
    const moved = db.prepare("INSERT INTO price_changes (product_id, was, price, advised, day, at) VALUES (?, ?, ?, ?, ?, ?)");
    for (const i of items) {
      const old = known.get(i);
      const before = old && repo.product(old.id);
      if (before && before.price !== i.price) moved.run(before.id, before.price, i.price, advisedPrice(adviceFor(user, before, repo.rivals(before.id), repo.changes(20, before.id), now, worthAt(before))), day, at);
      const sku = old?.external_sku ?? ++next;
      const group = old?.external_product ?? groups.get(i.title.toLowerCase()) ?? sku;
      groups.set(i.title.toLowerCase(), group);
      const { id } = upsert.get({ ...i, shop: shopId, market: shop.marketplace, group, sku, at }) as { id: number };
      ids.push(id);
      point.run({ id, day, price: i.price, stock: i.stock });
      if (i.cost !== null && before?.cost !== i.cost) repo.setCost(id, i.cost, "file");
    }
    db.prepare("UPDATE shops SET status = 'ok', synced_at = ?, tried_at = ? WHERE id = ?").run(at, at, shopId);
  })();
  // Natija ekranda turibdi, shuning uchun xabar yuborilmaydi.
  raiseAlerts(db, shop, at, true);
  return ids;
}

/** Egasi kabinetda narxni o'zgartirib, yangisini shu yerga yozdi. Tarix va o'zgarishlar ro'yxatiga ham tushadi. */
export function movePrice(db: Db, userId: number, id: number, price: number, now = new Date()): boolean {
  const p = ownerRepo(db, userId).product(id);
  if (!p?.by_hand) return false;
  if (p.price === price) return true;
  return importTable(db, userId, p.shop_id, [{ title: p.title, variant: p.variant, code: p.code, price, cost: null, stock: null, sold: null, commission: null, delivery: null }], { now }).includes(id);
}
