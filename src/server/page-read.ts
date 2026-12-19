import { z } from "zod";
import { MAX_SOM } from "@/core/money";
import type { Db } from "@/db";
import { ownerRepo } from "@/db/repo";
import { readLink, recordRival, rivalLink, rivalView } from "./watch";

const id = z.int().min(1).max(1e12);
/** Uzumdan boshqa do'kon: bitta tovar, bitta narx. */
const ShopRead = z.object({
  shop: z.object({
    url: z.string().max(2_000),
    title: z.string().max(300),
    seller: z.string().max(200).nullable(),
    price: z.int().min(1).max(MAX_SOM),
    inStock: z.boolean(),
    /** Narx sahifadan o'qilmadi, odam o'zi yozdi. */
    typed: z.boolean(),
  }),
  for: id.optional(),
});
const UzumRead = z.object({
  page: z.object({
    product: id,
    sku: id.nullable(),
    title: z.string().max(300),
    seller: z.string().max(200).nullable(),
    url: z.string().max(1_000),
    skus: z.array(z.object({ sku: id, price: z.int().min(1).max(MAX_SOM), inStock: z.boolean() })).min(1).max(200),
  }),
  /** Yangi raqobatchi qaysi tovar uchun. Bo'lmasa faqat kuzatuvdagilar yangilanadi. */
  for: id.optional(),
});
export const PageRead = z.union([UzumRead, ShopRead]);
export type PageRead = z.infer<typeof UzumRead>;
export type ShopRead = z.infer<typeof ShopRead>;

/** Sotuvda bor turlarning eng arzoni; hech biri bo'lmasa, umuman eng arzoni. */
const lowest = (skus: PageRead["page"]["skus"]) => {
  const live = skus.filter((s) => s.inStock);
  return (live.length > 0 ? live : skus).reduce((m, s) => (s.price < m.price ? s : m));
};

type Result = "ok" | "bad" | "full";
export const applyRead = (db: Db, userId: number, read: PageRead | ShopRead, now = new Date()): Result => ("shop" in read ? applyShop(db, userId, read, now) : applyPage(db, userId, read, now));

function applyShop(db: Db, userId: number, { shop, for: productId }: ShopRead, now: Date): Result {
  const link = rivalLink(shop.url);
  // Uzum sahifasi o'z yo'li bilan keladi: unda turlari va o'z tovari tekshiriladi.
  if (!link || link.product !== null) return "bad";
  const repo = ownerRepo(db, userId, () => now.toISOString());
  const seen = { price: shop.price, in_stock: shop.inStock, source: shop.typed ? "hand" : "page" } as const;
  for (const r of repo.rivals().filter((x) => x.external_product === null && x.url === link.url)) recordRival(db, userId, r.id, { ...seen, title: shop.title || undefined, seller: shop.seller }, now);
  if (productId === undefined) return "ok";
  if (!repo.product(productId)) return "bad";
  const added = repo.addRival(productId, { external_product: null, external_sku: null, url: link.url, title: shop.title || link.name, seller: shop.seller, ...seen });
  return added === null ? "full" : "ok";
}

export function applyPage(db: Db, userId: number, { page, for: productId }: PageRead, now = new Date()): Result {
  const link = readLink(page.url);
  if (!link || link.product !== page.product) return "bad";
  const repo = ownerRepo(db, userId, () => now.toISOString());
  const pick = (sku: number | null) => (sku === null ? lowest(page.skus) : page.skus.find((s) => s.sku === sku));
  for (const r of repo.rivals().filter((x) => x.external_product === page.product)) {
    const s = pick(r.external_sku);
    if (s) recordRival(db, userId, r.id, { price: s.price, in_stock: s.inStock, source: "page", title: page.title || undefined, seller: page.seller }, now);
  }
  if (productId === undefined) return "ok";
  const product = repo.product(productId);
  const s = pick(page.sku);
  if (!product || !s || product.external_product === page.product) return "bad";
  const added = repo.addRival(productId, { external_product: page.product, external_sku: page.sku, url: page.sku === null ? link.url.replace(/\?.*$/, "") : link.url, title: page.title || link.name || "Uzum", seller: page.seller, price: s.price, in_stock: s.inStock, source: "page" });
  return added === null ? "full" : "ok";
}

/** Kengaytma oynasiga kerak bo'ladigan eng kam ma'lumot. Tannarx va foyda berilmaydi. */
export function watchState(db: Db, userId: number, now = Date.now()) {
  const repo = ownerRepo(db, userId);
  const products = repo.products();
  return {
    lang: repo.user()!.lang,
    own: [...new Set(products.map((p) => p.external_product))],
    products: products.map((p) => ({ id: p.id, title: p.variant ? `${p.title}, ${p.variant}` : p.title })),
    watched: repo.rivals().flatMap((r) => (r.external_product === null && r.url === null ? [] : [{ product: r.external_product, for: r.product_id, title: r.seller ? `${r.title} (${r.seller})` : r.title, url: r.url, fresh: rivalView(r, now).fresh }])),
  };
}
