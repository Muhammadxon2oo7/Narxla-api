import { Halt, type Site } from "./http";
import { asPrice, plain, readProduct, seenNumbers, type Offer } from "./page";

/** Bitta do'kon uchun yig'ish qoidasi. Yangi do'kon qo'shish: shu ro'yxatga bitta yozuv va `tests/collect` ga saqlangan sahifa. */
export interface Shop extends Site {
  id: string;
  /** Sayt xaritasi. Ichki xaritalardan faqat `maps` ga mosi o'qiladi. */
  sitemap: string;
  maps: RegExp;
  /** Tovar sahifasi. Bir tovarning boshqa tildagi nusxasi olinmaydi. */
  goods: RegExp;
  read: (html: string) => Offer;
}

const old = (o: Offer, v: number | null): Offer => (v !== null && v > o.price ? { ...o, old: v } : o);
const pick = (html: string, re: RegExp) => asPrice(re.exec(html)?.[1]?.replace(/\D/g, ""));

/** Nuxt sahifasidagi haqiqiy narx tiyinda turadi, schema.org yozuvidagisi so'mda: faqat ikkinchisi olinadi. */
export const SHOPS: Shop[] = [
  {
    id: "asaxiy", hosts: ["asaxiy.uz"], gap: 3_000, budget: 250, sitemap: "https://asaxiy.uz/sitemap.xml", maps: /\/sitemap-goods\d+\.xml$/, goods: /^https:\/\/asaxiy\.uz\/product\/[^/?]+$/,
    read: (h) => old(readProduct(h), pick(h, /class="[^"]*price-box_old-price(?![^"]*d-none)[^"]*"[^>]*>([^<]+)</)),
  },
  {
    id: "olcha", hosts: ["olcha.uz"], gap: 3_000, budget: 250, sitemap: "https://olcha.uz/sitemap.xml", maps: /\/sitemaps\/sitemap\d+\.xml$/, goods: /^https:\/\/olcha\.uz\/ru\/product\/view\/[^/?]+$/,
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
    id: "maxcom", hosts: ["maxcom.uz"], gap: 5_000, budget: 150, sitemap: "https://maxcom.uz/sitemap.xml", maps: /\/sitemap\/products$/, goods: /^https:\/\/maxcom\.uz\/product\/[^/?]+$/,
    read: readMaxcom,
  },
];

/** Maxcom sahifasida schema.org yozuvi yo'q: nomi h1 da, narxi ko'rinadigan matnda. */
function readMaxcom(html: string): Offer {
  const title = plain((/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "").replace(/<[^>]+>/g, " "));
  const price = pick(html, /class="[^"]*(?:price|narx)[^"]*"[^>]*>(?:\s*<[^>]+>)*\s*([\d\s\u00a0.,]+)\s*(?:<[^>]+>\s*)*(?:сум|so'm|UZS)/i);
  if (!title) throw new Halt("shape", "nom yo'q");
  if (price === null || !seenNumbers(html).has(price)) throw new Halt("gone", "narx yo'q");
  return { title, brand: null, code: null, category: null, price, old: null, inStock: !/Нет в наличии/.test(html), method: "text" };
}
