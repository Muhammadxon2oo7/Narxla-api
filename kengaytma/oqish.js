/**
 * Sahifadagi schema.org yozuvidan tovar narxini oladi. Sahifaning o'ziga tegmaydi, tarmoqqa chiqmaydi.
 * Narx kartasiz narx: sotuvchi kabinetidagi narx bilan solishtirish uchun shu kerak.
 * Yozuv ochiq turgan tovarniki ekaniga ishonch bo'lmasa, null qaytadi.
 */
// eslint-disable-next-line no-unused-vars
function readPage(texts, href) {
  const idOf = (u) => Number(/\/product\/(?:[^/?#]*-)?(\d{1,12})\/?(?:[?#]|$)/.exec(String(u ?? ""))?.[1] ?? 0);
  const product = idOf(href);
  if (!product) return null;
  const nodes = [];
  for (const text of texts) {
    try {
      const data = JSON.parse(text);
      for (const x of [data].flat()) nodes.push(...(Array.isArray(x?.["@graph"]) ? x["@graph"] : [x]));
    } catch { /* buzilgan yozuv o'tkazib yuboriladi */ }
  }
  const main = nodes.find((x) => (x?.["@type"] === "Product" || x?.["@type"] === "ProductGroup") && idOf(x["@id"] ?? x.url) === product);
  if (!main) return null;
  const skus = (main["@type"] === "ProductGroup" ? [main.hasVariant ?? []].flat() : [main]).flatMap((x) => {
    const offer = [x?.offers ?? []].flat()[0];
    const price = Number(offer?.price);
    const sku = Number(x?.sku);
    if (offer?.priceCurrency !== "UZS" || !Number.isSafeInteger(price) || price <= 0 || !Number.isSafeInteger(sku) || sku <= 0) return [];
    return [{ sku, price, inStock: /InStock|LimitedAvailability/.test(String(offer.availability)), seller: typeof offer.seller?.name === "string" ? offer.seller.name.slice(0, 120) : null }];
  });
  if (skus.length === 0) return null;
  const url = new URL(href);
  const asked = Number(url.searchParams.get("skuId"));
  return {
    product,
    sku: skus.some((s) => s.sku === asked) ? asked : null,
    title: String(main.name ?? "").slice(0, 200),
    seller: skus.find((s) => s.seller)?.seller ?? null,
    url: url.origin + url.pathname + (asked ? `?skuId=${asked}` : ""),
    skus: skus.slice(0, 200).map(({ sku, price, inStock }) => ({ sku, price, inStock })),
  };
}
