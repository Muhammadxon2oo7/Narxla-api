import type { Db } from "@/db";
import { ownerRepo, type User } from "@/db/repo";
import { translator } from "@/i18n";
import type { RivalRow } from "./csv";
import { recordRival, rivalLink } from "./watch";

/**
 * Jadvaldagi raqobatchilar. Bor bo'lsa narxi yangilanadi, yo'q bo'lsa qo'shiladi.
 * Narxi o'zgarmagan qatorga tegilmaydi: eski fayl qayta yuklansa, eskirgan narx yangi bo'lib ko'rinmasin.
 */
export function importRivalRows(db: Db, user: User, rows: RivalRow[]): { count: number; skipped: number[] } {
  const repo = ownerRepo(db, user.id);
  const products = new Map(repo.products().map((p) => [p.id, p]));
  const skipped: number[] = [];
  let count = 0;
  db.transaction(() => {
    const rivals = Map.groupBy(repo.rivals(), (r) => r.product_id);
    for (const row of rows) {
      const product = products.get(row.product);
      const link = row.link ? rivalLink(row.link) : null;
      const own = link?.product != null && product?.marketplace === "uzum" && link.product === product.external_product;
      if (!product || own || (row.link && !link)) {
        skipped.push(row.line);
        continue;
      }
      const list = rivals.get(product.id) ?? [];
      const same = row.rival !== null ? list.find((r) => r.id === row.rival)
        : link ? list.find((r) => (link.product === null ? r.url === link.url : r.external_product === link.product && r.external_sku === link.sku))
        : list.find((r) => r.url === null && r.title === row.name);
      if (same) {
        if (same.price === row.price) continue;
        recordRival(db, user.id, same.id, { price: row.price, in_stock: true, source: "hand" });
        same.price = row.price;
        count++;
        continue;
      }
      const title = row.name || link?.name || translator(user.lang)("rival.name");
      const id = repo.addRival(product.id, { external_product: link?.product ?? null, external_sku: link?.sku ?? null, url: link?.url ?? null, title, seller: link && row.name ? row.name : null, price: row.price, in_stock: true, source: "hand" });
      if (id === null) {
        skipped.push(row.line);
        continue;
      }
      rivals.set(product.id, [...list, repo.rival(id)!]);
      count++;
    }
  })();
  return { count, skipped };
}
