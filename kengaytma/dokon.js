/**
 * Uzumdan boshqa do'kon sahifasidan bitta tovar narxini oladi. Kengaytma belgisi bosilgandagina ishga tushadi.
 * Do'konlar qidiruv tizimlari uchun qo'yadigan ochiq yozuvdan o'qiydi: schema.org, meta teglar.
 * Narx so'mda ekani yozilmagan yoki sahifada bir necha tovar bo'lsa, narx null qoladi va odam o'zi yozadi.
 */
function readShop({ ld, meta, props, title, href }) {
  const at = new URL(href);
  if (at.protocol !== "https:" || at.pathname.length < 3 || /(^|\.)uzum\.uz$/.test(at.hostname)) return null;
  const ids = [...at.searchParams].filter(([k, v]) => /^(?:id|pid|sku|skuid|item|itemid|offerid|variant|product|product_?id)$/i.test(k) && /^[\w-]{1,40}$/.test(v)).map(([k, v]) => `${k}=${v}`).join("&");
  const url = `https://${at.hostname}${at.pathname}${ids && `?${ids}`}`.slice(0, 600);
  const isSom = (c) => /^(?:UZS|SUM|СУМ|SO['’ʻ‘]?M)$/i.test(String(c ?? "").trim());
  const number = (v) => {
    const s = String(v ?? "").replace(/[\s\u00A0\u202F]/g, "").replace(/,(?=\d{3}(?:\D|$))/g, "");
    const n = /^\d{1,12}(?:[.,]\d{1,2})?$/.test(s) ? Math.round(Number(s.replace(",", "."))) : 0;
    return n >= 100 && n <= 1e9 ? n : null;
  };
  const list = (x) => [x ?? []].flat();
  const is = (x, type) => list(x?.["@type"]).some((k) => String(k).split("/").pop() === type);
  const nodes = [];
  for (const text of ld) {
    try {
      for (const x of list(JSON.parse(text))) nodes.push(...list(x?.["@graph"]), x, ...list(x?.mainEntity));
    } catch { /* buzilgan yozuv o'tkazib yuboriladi */ }
  }
  const products = nodes.filter((x) => is(x, "Product") || is(x, "ProductGroup"));
  const here = (x) => {
    try { return new URL(x.url ?? x["@id"], href).pathname.replace(/\/$/, "") === at.pathname.replace(/\/$/, ""); } catch { return false; }
  };
  const main = products.length === 1 ? products[0] : products.find(here);
  const offers = main ? [main, ...list(main.hasVariant)].flatMap((x) => list(x?.offers)).flatMap((o) => (is(o, "AggregateOffer") && o.lowPrice == null ? list(o.offers) : [o])).flatMap((o) => {
    const spec = list(o?.priceSpecification)[0];
    const price = isSom(o?.priceCurrency ?? spec?.priceCurrency) ? number(o?.lowPrice ?? o?.price ?? spec?.price) : null;
    return price ? [{ price, inStock: !/OutOfStock|SoldOut|Discontinued/.test(String(o.availability)), seller: o.seller?.name }] : [];
  }) : [];
  const live = offers.filter((o) => o.inStock);
  let best = (live.length ? live : offers).sort((a, b) => a.price - b.price)[0] ?? null;
  const tag = (...names) => names.map((n) => meta.find(([k]) => k === n)?.[1]).find(Boolean);
  if (!best && isSom(tag("product:price:currency", "og:price:currency"))) {
    const price = number(tag("product:sale_price:amount", "product:price:amount", "og:price:amount"));
    if (price) best = { price, inStock: !/out|oos/i.test(tag("product:availability", "og:availability") ?? "") };
  }
  if (!best) {
    const prices = new Set(props.filter(([k]) => k === "price").map(([, v]) => number(v)).filter(Boolean));
    const money = props.filter(([k]) => k === "priceCurrency");
    if (prices.size === 1 && money.length && money.every(([, v]) => isSom(v))) best = { price: [...prices][0], inStock: !props.some(([k, v]) => k === "availability" && /OutOfStock/.test(v)) };
  }
  const word = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  return {
    url,
    title: (word(main?.name) || word(tag("og:title")) || word(title) || at.hostname).slice(0, 200),
    seller: (word(best?.seller) || word(tag("og:site_name")) || at.hostname.replace(/^(?:www|m)\./, "")).slice(0, 120),
    price: best?.price ?? null,
    inStock: best?.inStock ?? true,
  };
}
typeof document === "undefined" ? null : readShop({
  ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
  meta: [...document.querySelectorAll("meta[property], meta[name]")].map((m) => [m.getAttribute("property") ?? m.getAttribute("name"), m.content]),
  props: [...document.querySelectorAll("[itemprop]")].slice(0, 2_000).map((x) => [x.getAttribute("itemprop"), x.getAttribute("content") ?? x.getAttribute("href") ?? x.textContent]),
  title: document.title,
  href: location.href,
});
