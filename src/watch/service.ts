import type { Som } from "@/core/money";
import { MAX_SOM } from "@/core/money";
import type { Db } from "@/db";
import { errorKind, log } from "@/server/log";
import { recordRival } from "@/server/watch";
import { tashkentDay } from "@/tariffs";

/**
 * Pullik bozor ma'lumoti xizmati (SellerPro API, Business tarifi). Egasi kalit bergandagina ishlaydi.
 *
 * Rasmiy hujjatda manzil, sarlavha va xato kodlari bor, lekin javob maydonlarining nomi yozilmagan.
 * Shuning uchun narx maydoni taxmin qilinmaydi: uni `npm run narx-manba` bilan bir marta ko'rib, SELLERPRO_FIELD ga yoziladi.
 */
const ORIGIN = "https://sellerpro.uz";
export type ServiceFail = "key" | "limit" | "missing" | "down" | "changed";
export class ServiceError extends Error {
  constructor(readonly kind: ServiceFail) {
    super(`xizmat: ${kind}`);
    this.name = "ServiceError";
  }
}
type Transport = (url: string, init: RequestInit) => Promise<Response>;
const network: Transport = (url, init) => fetch(url, init);

export async function readService(key: string, product: number, transport: Transport = network): Promise<unknown> {
  if (!Number.isSafeInteger(product) || product <= 0) throw new ServiceError("missing");
  let r: Response;
  try {
    r = await transport(`${ORIGIN}/api/v1/products/${product}`, { method: "GET", headers: { "X-Api-Key": key, Accept: "application/json" }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ServiceError("down");
  }
  if ([401, 402, 403].includes(r.status)) throw new ServiceError("key");
  if (r.status === 404) throw new ServiceError("missing");
  if (r.status === 429) throw new ServiceError("limit");
  if (!r.ok) throw new ServiceError("down");
  return r.json().catch(() => { throw new ServiceError("changed"); });
}
/** "data.price" kabi yo'l bo'yicha narx. Butun so'm bo'lmasa, taxmin qilinmaydi. */
export function priceAt(body: unknown, path: string): Som {
  const v = path.split(".").reduce<unknown>((x, k) => (x !== null && typeof x === "object" && Object.hasOwn(x, k) ? (x as Record<string, unknown>)[k] : undefined), body);
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v <= 0 || v > MAX_SOM) throw new ServiceError("changed");
  return v;
}

const DAY_READS = 1_500;
/** Xizmat kechasi yangilanadi, shuning uchun har tovar kuniga bir marta so'raladi. Bir tovarni necha kishi kuzatsa ham so'rov bitta. */
export async function pollService(db: Db, o: { key: string; field: string; now?: Date; transport?: Transport; pause?: number; batch?: number }): Promise<number> {
  const now = o.now ?? new Date();
  if ((now.getUTCHours() + 5) % 24 < 6) return 0;
  const day = tashkentDay(now);
  const asked = (db.prepare("SELECT count(*) n FROM service_reads WHERE day = ?").get(day) as { n: number }).n;
  const due = db
    .prepare("SELECT DISTINCT external_product AS product FROM rivals r WHERE external_product IS NOT NULL AND NOT EXISTS (SELECT 1 FROM service_reads s WHERE s.product = r.external_product AND s.day = ?) ORDER BY product LIMIT ?")
    .all(day, Math.max(0, Math.min(o.batch ?? 40, DAY_READS - asked))) as { product: number }[];
  let done = 0;
  for (const { product } of due) {
    try {
      const price = priceAt(await readService(o.key, product, o.transport), o.field);
      db.prepare("INSERT OR REPLACE INTO service_reads (product, day) VALUES (?, ?)").run(product, day);
      // Xizmat tovar narxini beradi, turi bo'yicha emas: aniq turi tanlangan raqobatchiga yozilmaydi.
      const list = db.prepare("SELECT r.id, s.user_id, r.in_stock FROM rivals r JOIN products p ON p.id = r.product_id JOIN shops s ON s.id = p.shop_id WHERE r.external_product = ? AND r.external_sku IS NULL").all(product) as { id: number; user_id: number; in_stock: number }[];
      for (const r of list) recordRival(db, r.user_id, r.id, { price, in_stock: r.in_stock === 1, source: "service" }, now);
      done++;
    } catch (e) {
      if (e instanceof ServiceError && e.kind === "missing") db.prepare("INSERT OR REPLACE INTO service_reads (product, day) VALUES (?, ?)").run(product, day);
      else {
        log("job_failed", { job: "service", kind: e instanceof ServiceError ? e.kind : errorKind(e) });
        throw e;
      }
    }
    await new Promise((r) => setTimeout(r, o.pause ?? 1_100));
  }
  return done;
}
