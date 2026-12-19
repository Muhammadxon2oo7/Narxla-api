/**
 * Uzum bilan ruxsat etilgan yagona suhbat: shu uchta o'qish so'rovi.
 * Ro'yxatda yo'q manzil tarmoqqa chiqmaydi.
 */
export const UZUM_ORIGIN = "https://api-seller.uzum.uz";
const BASE = "/api/seller-openapi";

export type ReadRoute = "shops" | "products" | "orders";

interface RouteRule {
  pattern: RegExp;
  params: ReadonlySet<string>;
}

export const READ_ROUTES: Readonly<Record<ReadRoute, RouteRule>> = Object.freeze({
  shops: { pattern: /^\/api\/seller-openapi\/v1\/shops$/, params: new Set<string>() },
  products: {
    pattern: /^\/api\/seller-openapi\/v1\/product\/shop\/[1-9]\d{0,15}$/,
    params: new Set(["page", "size", "filter", "sortBy", "order"]),
  },
  orders: {
    pattern: /^\/api\/seller-openapi\/v1\/finance\/orders$/,
    params: new Set(["page", "size", "group", "dateFrom", "dateTo", "shopIds"]),
  },
});

export const pathOf = {
  shops: () => `${BASE}/v1/shops`,
  products: (shopId: number) => `${BASE}/v1/product/shop/${shopId}`,
  orders: () => `${BASE}/v1/finance/orders`,
} as const;

export const READ_HEADERS: ReadonlySet<string> = new Set(["authorization", "accept"]);

export class ReadOnlyViolation extends Error {
  constructor(detail: string) {
    super(`Faqat o'qishga ruxsat bor: ${detail}`);
    this.name = "ReadOnlyViolation";
  }
}

/** So'rov faqat o'qish ekanini tekshiradi. Mos kelmasa, xato tashlaydi. */
export function assertReadOnly(method: string, url: URL, hasBody: boolean, headers: string[] = []): void {
  if (method !== "GET") throw new ReadOnlyViolation(`metod ${method}`);
  if (hasBody) throw new ReadOnlyViolation("so'rov tanasi");
  // Ba'zi serverlar "X-HTTP-Method-Override" kabi sarlavha bilan GET'ni yozuvga aylantiradi.
  const extra = headers.find((h) => !READ_HEADERS.has(h.toLowerCase()));
  if (extra) throw new ReadOnlyViolation(`sarlavha ${extra}`);
  if (url.origin !== UZUM_ORIGIN) throw new ReadOnlyViolation("boshqa manzil");
  if (url.username || url.password || url.hash) throw new ReadOnlyViolation("manzil shakli");
  const rule = Object.values(READ_ROUTES).find((r) => r.pattern.test(url.pathname));
  if (!rule) throw new ReadOnlyViolation(`yo'l ${url.pathname}`);
  for (const key of url.searchParams.keys()) {
    if (!rule.params.has(key)) throw new ReadOnlyViolation(`parametr ${key}`);
  }
}
