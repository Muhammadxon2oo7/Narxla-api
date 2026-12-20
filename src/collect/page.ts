import { MAX_SOM, type Som } from "@/core/money";
import { Halt } from "./http";
import { shopImage } from "./images";

/** Do'kon sahifasidan olinadigan hamma narsa: faqat fakt. Rasm fayli, tavsif, sharh va odamlarning ismi olinmaydi. */
export interface Offer {
  title: string;
  brand: string | null;
  code: string | null;
  category: string | null;
  price: Som;
  /** Chizilgan narx, hozirgisidan baland bo'lsagina. */
  old: Som | null;
  inStock: boolean;
  /** jsonld+text: tuzilgan yozuvdagi narx sahifada ko'rinadigan narx bilan ham bir xil. */
  method: "jsonld+text" | "jsonld" | "text";
  /** Bitta saytda ko'p sotuvchi bo'lsa, kimniki ekani. */
  seller?: string | null;
  /** Sharhlar soni: sahifada hammaga ko'rinadi. */
  reviews?: number | null;
  /** Jami buyurtmalar. Market 10 tadan keyin quyi chegarani yozadi: "900+" 900 bo'lib saqlanadi. */
  orders?: number | null;
  /** Shu hafta nechta odam sotib olgani. Market buni har doim ham yozmaydi: null "noma'lum". */
  week?: number | null;
  /** Reyting, o'ndan bir aniqlikda: 4,7 bo'lsa 47. */
  rating?: number | null;
  /** Sahifada nechta rasm borligi. */
  photos?: number | null;
  /** Birinchi rasmining marketdagi manzili. Faylning o'zi ko'chirilmaydi: rasm marketning o'zidan ko'rinadi. */
  image?: string | null;
}

const ENTITY: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", laquo: "«", raquo: "»", rsquo: "'", lsquo: "'" };
export const plain = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (all, d, x, n) => (d ? String.fromCodePoint(Number(d)) : x ? String.fromCodePoint(parseInt(x, 16)) : (ENTITY[String(n).toLowerCase()] ?? all))).replace(/\s+/g, " ").trim();

type Json = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const isObject = (v: unknown): v is Json => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? plain(v).slice(0, 300) : typeof v === "number" ? String(v) : null);
const named = (v: unknown) => (isObject(v) ? text(v.name) : text(v));

export function blocks(html: string): Json[] {
  return [...html.matchAll(/<script[^>]+type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(([, body]) => {
    try {
      return list(JSON.parse(body!.replace(/[\u0000-\u001f]+/g, " "))).flatMap((x) => (isObject(x) && Array.isArray(x["@graph"]) ? x["@graph"] : [x])).filter(isObject);
    } catch {
      return [];
    }
  });
}
const typed = (b: Json, name: string) => list(b["@type"]).includes(name);

/** Butun so'mdagi narx. Tiyinli qiymat yaxlitlanmaydi, nol va juda katta son narx emas. */
export function asPrice(v: unknown): Som | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[\s\u00a0]/g, "").replace(",", ".")) : NaN;
  return Number.isSafeInteger(n) && n >= 100 && n <= MAX_SOM ? n : null;
}

/** Sahifada odam ko'radigan sonlar: kod va uslublar olib tashlanadi. */
export function seenNumbers(html: string): Set<number> {
  const body = plain(html.replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/[\u00a0\u202f\u2009]/g, " ");
  return new Set([...body.matchAll(/\d{1,3}(?:[ .,]\d{3})+|\d{3,}/g)].map(([x]) => Number(x.replace(/[ .,]/g, ""))));
}

/** Tovar yozuvi bor, taklifi yo'q: do'kon uni sotuvdan olgan, sahifasini esa qoldirgan. */
export const NO_OFFER = "taklif yo'q";

/** schema.org Product yozuvi: do'konlar uni qidiruv tizimlari o'qishi uchun ochiq qo'yadi. */
export function readProduct(html: string): Offer {
  const all = blocks(html);
  const p = all.find((b) => typed(b, "Product"));
  if (!p) throw new Halt("shape", "Product yo'q");
  const offers = list(p.offers).filter(isObject);
  const offer = offers.length === 1 && typed(offers[0]!, "AggregateOffer") ? offers[0]! : offers[0];
  const title = text(p.name);
  const currency = text(offer?.priceCurrency);
  const price = asPrice(offer?.price ?? offer?.lowPrice);
  if (title && !offer) throw new Halt("gone", NO_OFFER);
  if (!title || !offer || (currency !== null && currency !== "UZS")) throw new Halt("shape", "nom yoki valyuta yo'q");
  // Sotuvda yo'q tovarda narx bo'lmasligi oddiy hol: shakl buzilgani emas.
  if (price === null) throw new Halt("gone", "narx yo'q");
  const seen = seenNumbers(html);
  const crumbs = all.find((b) => typed(b, "BreadcrumbList"));
  const path = list(crumbs?.itemListElement).filter(isObject).map((x) => named(x) ?? named(x.item)).filter((x) => x !== null);
  const stock = text(offer.availability)?.split("/").at(-1) ?? "";
  return {
    title,
    brand: named(p.brand),
    code: text(p.mpn) ?? text(p.sku),
    category: path.length >= 3 ? path.slice(1, -1).join(" > ") : text(p.category),
    price,
    old: null,
    inStock: !/OutOfStock|SoldOut|Discontinued/i.test(stock),
    method: seen.has(price) ? "jsonld+text" : "jsonld",
    image: shopImage(list(p.image).map((x) => (isObject(x) ? text(x.url) : text(x))).find((x) => x !== null) ?? null),
  };
}

/** Sayt xaritasidagi manzillar. Ichki xaritalar ham shu ko'rinishda. */
export const locations = (xml: string): { url: string; changed: string | null }[] =>
  [...xml.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/g)].flatMap(([, body]) => {
    const url = /<loc>\s*([^<\s]+)\s*<\/loc>/.exec(body!)?.[1];
    return url ? [{ url: plain(url), changed: /<lastmod>\s*([^<\s]+)/.exec(body!)?.[1] ?? null }] : [];
  });
/** Manzildagi nom: "smartfon-honor-x9d-12-256gb-64451" dan "smartfon honor x9d 12 256gb". */
export function nameInUrl(url: string): string {
  const last = new URL(url).pathname.replace(/\/$/, "").split("/").at(-1) ?? "";
  let s = last;
  try { s = decodeURIComponent(last); } catch { /* buzilgan belgi bo'lsa, borligicha */ }
  return s.replace(/[-_+]+/g, " ").toLowerCase().trim().slice(0, 240);
}

/** Sahifada hammaga ko'rinadigan talab belgilari. Topilmagani null: nol emas, noma'lum. */
export function readDemand(html: string): Pick<Offer, "orders" | "week"> {
  const label = (id: string) => [...html.matchAll(new RegExp(`data-test-id="${id}"[^>]*>(?:<!--[\\s\\S]*?-->)*([^<]{1,80})`, "g"))].map((m) => plain(m[1]!));
  const count = (list: string[], re: RegExp) => {
    const n = list.map((x) => re.exec(x)?.[1]).find((x) => x !== undefined);
    const v = n === undefined ? NaN : Number(n.replace(/\D/g, ""));
    return Number.isSafeInteger(v) && v > 0 && v < 100_000_000 ? v : null;
  };
  return { orders: count(label("text__product-orders"), /^([\d\s]+)\+?\s*заказ/i), week: count(label("text__product-banner"), /^([\d\s]+)\+?\s*человека?\s+купил/i) };
}

/** Faqat marketning o'z rasm serveridagi manzil olinadi. Begona manzil saqlanmaydi. */
export function imageOf(v: unknown): string | null {
  const first = list(v).map((x) => (isObject(x) ? text(x.url) : text(x))).find((x) => x !== null);
  const id = /^https:\/\/images\.uzum\.uz\/([a-z0-9]{8,40})\//.exec(first ?? "")?.[1];
  return id ? `https://images.uzum.uz/${id}/t_product_540_low.jpg` : null;
}

/**
 * Bitta sahifada tovarning hamma turi: har biri o'z narxi va manzili bilan. Narx sotuvchi qo'ygan oddiy narx:
 * market o'z kartasi yoki aksiyasi uchun beradigan qo'shimcha chegirma bunga kirmaydi.
 */
export function readVariants(html: string): { url: string; offer: Offer }[] {
  const all = blocks(html);
  const group = all.find((b) => typed(b, "ProductGroup"));
  const kinds = group ? list(group.hasVariant).filter(isObject) : all.filter((b) => typed(b, "Product"));
  if (kinds.length === 0) throw new Halt("shape", "tovar yo'q");
  const seen = seenNumbers(html);
  const crumbs = all.find((b) => typed(b, "BreadcrumbList"));
  const path = list(crumbs?.itemListElement).filter(isObject).map(named).filter((x) => x !== null);
  const rating = (group ?? kinds[0]!).aggregateRating;
  const reviews = isObject(rating) ? Number(rating.reviewCount) : NaN;
  const stars = isObject(rating) ? Math.round(Number(rating.ratingValue) * 10) : NaN;
  const demand = readDemand(html);
  // Har turining o'z rasmlari bo'lishi mumkin: sahifada jami nechta har xil rasm turgani sanaladi.
  const photos = new Set([...(group ? list(group.image) : []), ...kinds.flatMap((k) => list(k.image))].map((x) => (isObject(x) ? text(x.url) : text(x))).filter((x) => x !== null)).size;
  const out = kinds.slice(0, 60).flatMap((k) => {
    const offer = list(k.offers).filter(isObject)[0];
    const [title, url, price] = [text(k.name) ?? text(group?.name), text(offer?.url) ?? text(k.url), asPrice(offer?.price)];
    if (!offer || !title || !url || price === null || (text(offer.priceCurrency) ?? "UZS") !== "UZS") return [];
    return [{
      url,
      offer: {
        title, brand: named(k.brand ?? group?.brand), code: text(k.sku), category: path.length >= 3 ? path.slice(2, -1).join(" > ") || null : null, price, old: null,
        inStock: !/OutOfStock|SoldOut|Discontinued/i.test(text(offer.availability) ?? ""), method: seen.has(price) ? "jsonld+text" as const : "jsonld" as const,
        seller: named(offer.seller), reviews: Number.isSafeInteger(reviews) && reviews >= 0 ? reviews : null,
        ...demand, rating: stars >= 10 && stars <= 50 ? stars : null, photos: photos || null, image: imageOf(k.image) ?? imageOf(group?.image),
      },
    }];
  });
  if (out.length === 0) throw new Halt("gone", "narx yo'q");
  return out;
}
