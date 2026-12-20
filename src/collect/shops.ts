import { Halt, type Site } from "./http";
import { asPrice, blocks, plain, readProduct, readVariants, seenNumbers, type Offer } from "./page";

/** Bitta do'kon uchun yig'ish qoidasi. Yangi do'kon qo'shish: shu ro'yxatga bitta yozuv va `tests/collect` ga saqlangan sahifa. */
export interface Shop extends Site {
  id: string;
  /** Sayt xaritasi. Ichki xaritalardan faqat `maps` ga mosi o'qiladi. */
  sitemap: string;
  maps: RegExp;
  /** Tovar sahifasi. Bir tovarning boshqa tildagi nusxasi olinmaydi. */
  goods: RegExp;
  read: (html: string) => Offer;
  /** Bitta sahifada bir nechta tur bo'lsa: har birining manzili va narxi. `goods` manzilining "?" gacha qismi sahifa hisoblanadi. */
  all?: (html: string) => { url: string; offer: Offer }[];
  /** Bitta tovar nomi uchun nechta sahifa ochiladi. Ko'p sotuvchili saytda ko'proq kerak. */
  tries?: number;
  /** Manzilida harf belgisi tushib qoladi: "шарф" u yerda "sarf". */
  bare?: true;
  /** Ro'yxatdan eng ko'pi bilan nechta manzil olinadi. */
  most?: number;
}

const old = (o: Offer, v: number | null): Offer => (v !== null && v > o.price ? { ...o, old: v } : o);
const pick = (html: string, re: RegExp) => asPrice(re.exec(html)?.[1]?.replace(/\D/g, ""));

/** Turlari bitta sahifada turadigan saytda sahifaning o'zi. */
export const pageOf = (s: Pick<Shop, "all">, url: string) => (s.all ? url.split("?")[0]! : url);

/** Nuxt sahifasidagi haqiqiy narx tiyinda turadi, schema.org yozuvidagisi so'mda: faqat ikkinchisi olinadi. */
export const SHOPS: Shop[] = [
  {
    id: "asaxiy", hosts: ["asaxiy.uz"], gap: 3_000, budget: 250, sitemap: "https://asaxiy.uz/sitemap.xml", maps: /\/sitemap-goods\d+\.xml$/, goods: /^https:\/\/asaxiy\.uz\/product\/[^/?]+$/,
    read: (h) => old(readProduct(h), pick(h, /class="[^"]*price-box_old-price(?![^"]*d-none)[^"]*"[^>]*>([^<]+)</)),
  },
  {
    id: "olcha", hosts: ["olcha.uz"], gap: 3_000, budget: 250, bare: true, sitemap: "https://olcha.uz/sitemap.xml", maps: /\/sitemaps\/sitemap\d+\.xml$/, goods: /^https:\/\/olcha\.uz\/ru\/product\/view\/[^/?]+$/,
    read: readProduct,
  },
  {
    id: "mediapark", hosts: ["mediapark.uz"], gap: 3_000, budget: 250, sitemap: "https://mediapark.uz/sitemap.xml", maps: /\/sitemaps\/products-ru-\d+\.xml$/, goods: /^https:\/\/mediapark\.uz\/products\/view\/[^/?]+$/,
    read: readProduct,
  },
  {
    id: "alifshop", hosts: ["alifshop.uz"], gap: 3_000, budget: 250, sitemap: "https://alifshop.uz/sitemap_index.xml", maps: /\/\d+-sitemap\.xml$/, goods: /^https:\/\/alifshop\.uz\/ru\/moderated-offer\/[^/?]+$/,
    read: readProduct,
  },
  {
    id: "brandstore", hosts: ["brandstore.uz"], gap: 3_000, budget: 250, sitemap: "https://brandstore.uz/sitemap.xml", maps: /$^/, goods: /^https:\/\/brandstore\.uz\/productPage\/[^/?]+$/,
    read: readProduct,
  },
  {
    id: "openshop", hosts: ["openshop.uz"], gap: 3_000, budget: 250, sitemap: "https://openshop.uz/sitemap.xml", maps: /\/sitemap\/product\d+\.xml$/, goods: /^https:\/\/openshop\.uz\/shop\/product\/[^/?]+\?lang=ru$/,
    read: readProduct,
  },
  {
    // Qidiruv, savat va ichki manzillar saytning o'z qoidasida yopiq, ular so'ralmaydi. Ochig'i: sayt xaritasi va undagi tovar sahifalari.
    id: "uzum", hosts: ["uzum.uz", "id.uzum.uz"], gap: 3_000, budget: 1_000, guest: true, tries: 8, most: 3_000_000, sitemap: "https://uzum.uz/ru/sitemaps/sitemap.xml", maps: /\/ru\/sitemaps\/products_\d+\.xml$/, goods: /^https:\/\/uzum\.uz\/ru\/product\/[^/?]+-\d+(?:\?skuId=\d+)?$/,
    read: (h) => readVariants(h)[0]!.offer, all: readVariants,
  },
  {
    id: "radius", hosts: ["radius.uz"], gap: 3_000, budget: 250, sitemap: "https://radius.uz/sitemap.xml", maps: /\/sitemap-products-\d+\.xml$/, goods: /^https:\/\/radius\.uz\/ru\/product\/\d+-[^/?]+$/,
    read: readProduct,
  },
  {
    id: "gopharm", hosts: ["gopharm.uz"], gap: 3_000, budget: 250, sitemap: "https://gopharm.uz/sitemap.xml", maps: /\/sitemap-product-ru-\d+\.xml$/, goods: /^https:\/\/gopharm\.uz\/product\/[^/?]+$/,
    read: readProduct,
  },
  {
    id: "creditasia", hosts: ["castore.uz"], gap: 3_000, budget: 250, sitemap: "https://castore.uz/sitemap.xml", maps: /goods-catalog-s1\.\d+\.xml$/, goods: /^https:\/\/castore\.uz\/product\/[^/?]+\/$/,
    read: readCreditAsia,
  },
  {
    id: "maxcom", hosts: ["maxcom.uz"], gap: 5_000, budget: 150, sitemap: "https://maxcom.uz/sitemap.xml", maps: /\/sitemap\/products$/, goods: /^https:\/\/maxcom\.uz\/product\/[^/?]+$/,
    read: readMaxcom,
  },
];

/** Tovar yozuvi ba'zi sahifalarda yo'q (masalan, sumkalarda). Unda nomi h1 da, to'liq to'lovdagi narxi narx blokida turadi: oylik to'lov bilan aralashmaydi. */
export function readCreditAsia(html: string): Offer {
  const title = plain((/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "").replace(/<[^>]+>/g, " "));
  const block = /class="ca_product_price_current"[^>]*>([\s\S]*?)<\/span>/i.exec(html)?.[1];
  if (blocks(html).some((b) => b["@type"] === "Product") || !title || block === undefined) return readProduct(html);
  const price = asPrice(plain(block.replace(/<[^>]+>/g, " ")).replace(/\D/g, ""));
  if (price === null) throw new Halt("gone", "narx yo'q");
  return { title, brand: null, code: null, category: null, price, old: null, inStock: !/class="block-not-available-text"/.test(html), method: "text" };
}

/** Maxcom sahifasida schema.org yozuvi yo'q: nomi h1 da, narxi ko'rinadigan matnda. */
function readMaxcom(html: string): Offer {
  const title = plain((/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "").replace(/<[^>]+>/g, " "));
  const price = pick(html, /class="[^"]*(?:price|narx)[^"]*"[^>]*>(?:\s*<[^>]+>)*\s*([\d\s\u00a0.,]+)\s*(?:<[^>]+>\s*)*(?:сум|so'm|UZS)/i);
  if (!title) throw new Halt("shape", "nom yo'q");
  if (price === null || !seenNumbers(html).has(price)) throw new Halt("gone", "narx yo'q");
  return { title, brand: null, code: null, category: null, price, old: null, inStock: !/Нет в наличии/.test(html), method: "text" };
}
