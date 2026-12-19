import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db";
import { createLocalUser, ownerRepo } from "@/db/repo";
import { createDevice, devices, DEVICES_MAX, deviceUser, removeDevice } from "@/server/devices";
import { extensionFiles, extensionZip } from "@/server/extension";
import { applyPage, applyRead, PageRead, watchState } from "@/server/page-read";
import { rivalLink } from "@/server/watch";
import { syncShop } from "@/sync/shop";
import type { UzumReader } from "@/uzum/client";
import { pollService, priceAt, readService, ServiceError } from "@/watch/service";

type Page = PageRead["page"];
type Shop = { url: string; title: string; seller: string; price: number | null; inStock: boolean };
const source = (f: string) => readFileSync(`kengaytma/${f}`, "utf8");
const readPage = new Function(`${source("oqish.js")}; return readPage;`)() as (texts: string[], href: string) => Page | null;

const readShop = new Function(`${source("dokon.js").replace(/^typeof document[\s\S]*$/m, "")}; return readShop;`)() as (got: { ld: string[]; meta: [string, string][]; props: [string, string][]; title: string; href: string }) => Shop | null;
const shopPage = (o: Partial<Parameters<typeof readShop>[0]> = {}) => readShop({ ld: [], meta: [], props: [], title: "Termos 1 l", href: "https://dokon.uz/tovar/termos-1?utm_source=x", ...o });

const offer = (price: unknown, o: object = {}) => ({ "@type": "Offer", priceCurrency: "UZS", price, availability: "https://schema.org/InStock", seller: { name: "Do'kon B" }, ...o });
const single = (o: object = {}) => JSON.stringify({ "@graph": [{ "@type": "WebPage" }, { "@type": "Product", "@id": "https://uzum.uz/ru/product/termos-777", name: "Termos", sku: "71", offers: offer(95_000), ...o }] });
const group = JSON.stringify({ "@graph": [{ "@type": "ProductGroup", "@id": "https://uzum.uz/ru/product/uzuk-777", name: "Uzuk", hasVariant: [
  { "@type": "Product", sku: "71", offers: offer(39_000) }, { "@type": "Product", sku: "72", offers: offer(35_000, { availability: "https://schema.org/OutOfStock" }) }, { "@type": "Product", sku: "73", offers: offer(41_000) },
] }] });

describe("sahifadan narx o'qish", () => {
  it("bitta tovar", () => expect(readPage([single()], "https://uzum.uz/uz/product/termos-777?skuId=71&utm=1")).toEqual({ product: 777, sku: 71, title: "Termos", seller: "Do'kon B", url: "https://uzum.uz/uz/product/termos-777?skuId=71", skus: [{ sku: 71, price: 95_000, inStock: true }] }));
  it("bir necha turi bor tovar, tanlangani havoladan", () => {
    expect(readPage([group], "https://uzum.uz/ru/product/uzuk-777?skuId=73")).toMatchObject({ sku: 73, skus: [{ price: 39_000 }, { price: 35_000, inStock: false }, { price: 41_000 }] });
    expect(readPage([group], "https://uzum.uz/ru/product/uzuk-777")!.sku).toBeNull();
  });
  it("yozuv boshqa tovarniki, buzilgan yoki narxi shubhali bo'lsa, hech narsa qaytmaydi", () => {
    expect(readPage([single()], "https://uzum.uz/uz/product/boshqa-778")).toBeNull();
    expect(readPage(["{", "null", "[]"], "https://uzum.uz/uz/product/termos-777")).toBeNull();
    for (const offers of [offer("95 ming"), offer(0), offer(95.5), offer(95_000, { priceCurrency: "USD" }), null]) expect(readPage([single({ offers })], "https://uzum.uz/uz/product/termos-777")).toBeNull();
    expect(readPage([single()], "https://uzum.uz/uz/category/termos-777")).toBeNull();
  });
});

describe("boshqa do'kon sahifasi", () => {
  const ld = (x: object) => [JSON.stringify(x)];
  const product = (offers: unknown, o: object = {}) => ({ "@type": "Product", name: "Po'lat termos", offers, ...o });
  it("schema.org yozuvidan: oddiy, oraliqli, turlari bor", () => {
    expect(shopPage({ ld: ld(product(offer("95000.00"))) })).toEqual({ url: "https://dokon.uz/tovar/termos-1", title: "Po'lat termos", seller: "Do'kon B", price: 95_000, inStock: true });
    expect(shopPage({ ld: ld({ "@graph": [product({ "@type": "AggregateOffer", lowPrice: 88_000, highPrice: 99_000, priceCurrency: "UZS" })] }) })!.price).toBe(88_000);
    expect(shopPage({ ld: ld(product(undefined, { "@type": ["ProductGroup"], hasVariant: [product(offer(70_000, { availability: "OutOfStock" })), product(offer(91_000)), product(offer(96_000))] })) })).toMatchObject({ price: 91_000, inStock: true });
    expect(shopPage({ ld: ld(product({ "@type": "Offer", priceSpecification: { price: "1 290 000", priceCurrency: "UZS" } })) })!.price).toBe(1_290_000);
    expect(shopPage({ ld: ld(product(offer(5_000, { availability: "https://schema.org/OutOfStock" }))) })).toMatchObject({ price: 5_000, inStock: false });
  });
  it("meta teg va itemprop'dan", () => {
    expect(shopPage({ meta: [["product:price:amount", "120,000"], ["product:price:currency", "UZS"], ["og:title", "Choynak"], ["og:site_name", "Dokon"]] })).toMatchObject({ price: 120_000, title: "Choynak", seller: "Dokon" });
    expect(shopPage({ props: [["price", "45 000"], ["priceCurrency", "UZS"]] })!.price).toBe(45_000);
  });
  it("boshqa valyuta, bir necha tovar yoki shubhali narx o'qilmaydi: odam o'zi yozadi", () => {
    for (const got of [
      { ld: ld(product(offer(99, { priceCurrency: "USD" }))) }, { ld: ld(product(offer("95 ming"))) }, { ld: ["{", "null"] }, {},
      { ld: ld({ "@graph": [product(offer(1_000)), product(offer(2_000))] }) },
      { meta: [["product:price:amount", "99"], ["product:price:currency", "USD"]] as [string, string][] },
      { props: [["price", "45000"], ["price", "47000"], ["priceCurrency", "UZS"]] as [string, string][] },
    ]) expect(shopPage(got)).toMatchObject({ price: null, seller: "dokon.uz" });
  });
  it("bir necha tovardan shu manzildagisi tanlanadi", () => {
    expect(shopPage({ ld: ld({ "@graph": [product(offer(1_000), { url: "/boshqa" }), product(offer(2_000), { url: "/tovar/termos-1/" })] }) })!.price).toBe(2_000);
  });
  it("Uzum, http va bosh sahifa bu yo'l bilan o'qilmaydi", () => {
    for (const href of ["https://uzum.uz/uz/search?query=x", "https://m.uzum.uz/product/x-1", "http://dokon.uz/tovar/1", "https://dokon.uz/", "chrome://extensions/"]) expect(shopPage({ href })).toBeNull();
  });
  it("manzil serverdagi bilan bir xil chiqadi, aks holda kuzatuvdagi tovar tanilmay qoladi", () => {
    for (const href of ["https://dokon.uz/tovar/termos-1?utm_source=x", "https://www.dokon.uz/p.php?id=55&utm=1&skuId=7#sharh", "https://market.yandex.uz/product--termos/123?sku=9&clid=1"]) expect(rivalLink(href)!.url).toBe(shopPage({ href })!.url);
    expect(rivalLink("https://dokon.uz/p.php?id=55&utm=1")!.url).toBe("https://dokon.uz/p.php?id=55");
  });
});

describe("kengaytma xavfsizligi", () => {
  it("Uzum sahifasida faqat o'qiydi: bosish, yozish, tarmoq yo'q", () => {
    for (const f of ["oqish.js", "sahifa.js", "dokon.js"]) expect(source(f), f).not.toMatch(/fetch|XMLHttp|\.click\(|\.value\s*=|innerHTML|submit|createElement|location\s*=|eval/);
    expect(source("fon.js").match(/fetch\([^,]+/g)).toEqual(["fetch(`${APP}/api/kuzatuv`"]);
    expect(source("oyna.js")).not.toMatch(/innerHTML|insertAdjacent|fetch\(|eval/);
  });
  it("ruxsatlar eng kam", () => {
    const m = JSON.parse(source("manifest.json"));
    // activeTab: boshqa sayt faqat belgi bosilganda va faqat ochiq varaqda o'qiladi. Doimiy ruxsat so'ralmaydi.
    expect(m.permissions).toEqual(["activeTab", "scripting", "storage"]);
    expect(m.host_permissions).toEqual(["__APP__/*"]);
    expect(m.content_scripts).toHaveLength(1);
    expect(m.content_scripts[0].matches).toEqual(["https://uzum.uz/*product/*"]);
  });
  it("arxivda shu server manzili va hamma matn bor", () => {
    const files = new Map(extensionFiles().map((f) => [f.name, f.data.toString()]));
    for (const [name, text] of files) expect(text, name).not.toContain("__APP__");
    const used = [...files.get("oyna.js")!.matchAll(/t\("([\w.]+)"/g)].map((m) => m[1]!);
    const texts = new Function(`${files.get("matn.js")}; return MATN;`)() as Record<string, Record<string, string>>;
    for (const lang of ["uz", "uzc", "ru"]) for (const key of [...used, "ext.old", "ext.idle", "ext.update", "ext.err.code", "ext.err.full", "ext.err.net"]) expect(texts[lang]![key], `${lang} ${key}`).toBeTruthy();
    expect(extensionZip().subarray(0, 4).toString("latin1")).toBe("PK\x03\x04");
  });
});

let db: Db;
let alice: number;
let mine: number;
const now = new Date("2026-12-19T10:00:00Z");
const page = (o: Partial<Page> = {}): Page => ({ product: 777, sku: 71, title: "Begona termos", seller: "Do'kon B", url: "https://uzum.uz/uz/product/termos-777?skuId=71", skus: [{ sku: 71, price: 95_000, inStock: true }, { sku: 72, price: 90_000, inStock: false }], ...o });
beforeEach(async () => {
  db = openDb(":memory:");
  alice = createLocalUser(db);
  const repo = ownerRepo(db, alice);
  const id = repo.saveShop(10, "Do'kon", "shifr");
  const products = [{ productId: 1, title: "Termos", category: null, commission: null, skuList: [{ skuId: 11, skuTitle: null, skuFullTitle: null, characteristics: null, price: 100_000, purchasePrice: 50_000, commission: 15, archived: false, quantityActive: 3, quantityFbs: 0 }] }];
  await syncShop(db, repo.shop(id)!, { reader: { shops: async () => [], products: async () => products, sales: async () => [] } as unknown as UzumReader, now });
  mine = repo.products()[0]!.id;
});

describe("kengaytmadan kelgan narx", () => {
  it("kod faqat izi bilan saqlanadi, egasinikini ochadi, uzilsa ishlamaydi", () => {
    const code = createDevice(db, alice);
    expect(JSON.stringify(db.prepare("SELECT * FROM devices").all())).not.toContain(code);
    expect([deviceUser(db, code), deviceUser(db, `${code}x`), deviceUser(db, null)]).toEqual([alice, null, null]);
    const [d] = devices(db, alice);
    expect(removeDevice(db, createLocalUser(db), d!.id)).toBe(false);
    expect(removeDevice(db, alice, d!.id)).toBe(true);
    expect(deviceUser(db, code)).toBeNull();
    for (let i = 0; i < DEVICES_MAX + 3; i++) createDevice(db, alice);
    expect(devices(db, alice)).toHaveLength(DEVICES_MAX);
  });
  it("qo'shiladi, keyin ochilganda yangilanadi, aniq turi bo'yicha", () => {
    const repo = ownerRepo(db, alice);
    expect(applyPage(db, alice, { page: page(), for: mine }, now)).toBe("ok");
    expect(repo.rivals()).toMatchObject([{ external_sku: 71, price: 95_000, seller: "Do'kon B", source: "page" }]);
    expect(applyPage(db, alice, { page: page({ sku: 72, skus: [{ sku: 71, price: 88_000, inStock: true }, { sku: 72, price: 70_000, inStock: true }] }) }, now)).toBe("ok");
    expect(repo.rivals()).toMatchObject([{ price: 88_000, prev: 95_000 }]);
    expect(repo.alerts()[0]).toMatchObject({ kind: "rival", rival: 88_000 });
  });
  it("turi tanlanmagan bo'lsa, sotuvda borlarining eng arzoni olinadi", () => {
    applyPage(db, alice, { page: page({ sku: null, url: "https://uzum.uz/uz/product/termos-777" }), for: mine }, now);
    expect(ownerRepo(db, alice).rivals()).toMatchObject([{ external_sku: null, price: 95_000, url: "https://uzum.uz/uz/product/termos-777" }]);
  });
  it("kuzatuvda yo'q sahifa hech narsa yozmaydi; o'z tovari, begona manzil va begona tovar rad etiladi", () => {
    expect(applyPage(db, alice, { page: page() }, now)).toBe("ok");
    expect(applyPage(db, alice, { page: page({ url: "https://evil.com/product/x-777" }), for: mine }, now)).toBe("bad");
    expect(applyPage(db, alice, { page: page({ product: 1, url: "https://uzum.uz/uz/product/x-1" }), for: mine }, now)).toBe("bad");
    expect(applyPage(db, createLocalUser(db), { page: page(), for: mine }, now)).toBe("bad");
    expect(ownerRepo(db, alice).rivals()).toEqual([]);
  });
  it("boshqa do'kondan: qo'shiladi, yangilanadi, Uzum manzili bu yo'ldan o'tmaydi", () => {
    const shop = { url: "https://dokon.uz/tovar/termos-1", title: "Po'lat termos", seller: "Do'kon D", price: 92_000, inStock: true, typed: false };
    expect(PageRead.safeParse({ shop, for: mine }).success).toBe(true);
    expect(PageRead.safeParse({ shop: { ...shop, price: null } }).success).toBe(false);
    expect(applyRead(db, alice, { shop }, now)).toBe("ok");
    expect(ownerRepo(db, alice).rivals()).toEqual([]);
    expect(applyRead(db, alice, { shop, for: mine }, now)).toBe("ok");
    expect(applyRead(db, alice, { shop: { ...shop, price: 85_000 } }, now)).toBe("ok");
    expect(ownerRepo(db, alice).rivals()).toMatchObject([{ url: shop.url, price: 85_000, prev: 92_000, source: "page", seller: "Do'kon D" }]);
    expect(ownerRepo(db, alice).alerts().map((a) => a.kind)).toEqual(["rival"]);
    applyRead(db, alice, { shop: { ...shop, price: 84_000, typed: true } }, now);
    expect(ownerRepo(db, alice).rivals()).toMatchObject([{ price: 84_000, source: "hand" }]);
    expect(watchState(db, alice, now.getTime()).watched).toMatchObject([{ product: null, url: shop.url, for: mine }]);
    for (const url of ["https://uzum.uz/uz/product/termos-777", "https://uzum.uz/uz/category/x", "http://dokon.uz/x/1"]) expect(applyRead(db, alice, { shop: { ...shop, url }, for: mine }, now)).toBe("bad");
    expect(applyRead(db, createLocalUser(db), { shop, for: mine }, now)).toBe("bad");
  });
  it("oynaga tannarx va foyda berilmaydi", () => {
    applyPage(db, alice, { page: page(), for: mine }, now);
    const state = watchState(db, alice, now.getTime());
    expect(state).toMatchObject({ own: [1], products: [{ id: mine, title: "Termos" }], watched: [{ product: 777, for: mine, fresh: true }] });
    expect(JSON.stringify(state)).not.toContain("50000");
  });
  it("noto'g'ri shakl o'tmaydi", () => {
    for (const bad of [{}, { page: page({ skus: [] }) }, { page: page({ product: -1 }) }, { page: page({ skus: [{ sku: 1, price: 1.5, inStock: true }] }) }]) expect(PageRead.safeParse(bad).success).toBe(false);
  });
});

describe("ma'lumot xizmati", () => {
  const reply = (status: number, body: unknown = {}) => async () => new Response(JSON.stringify(body), { status });
  it("xato kodlari tushunarli turga aylanadi", async () => {
    for (const [status, kind] of [[401, "key"], [402, "key"], [403, "key"], [404, "missing"], [429, "limit"], [503, "down"]] as const) await expect(readService("k", 5, reply(status))).rejects.toMatchObject({ kind });
  });
  it("narx faqat aytilgan maydondan, butun so'm bo'lsa olinadi", () => {
    expect(priceAt({ data: { price: 95_000 } }, "data.price")).toBe(95_000);
    for (const [body, path] of [[{ data: {} }, "data.price"], [{ price: "95000" }, "price"], [{ price: 9.5 }, "price"], [{}, "constructor.length"], [null, "x"]] as const) expect(() => priceAt(body, path)).toThrow(ServiceError);
  });
  it("kuniga bir marta so'raydi, xabar qoldiradi, kechasi va chegaradan keyin to'xtaydi", async () => {
    ownerRepo(db, alice).addRival(mine, { external_product: 777, external_sku: null, url: null, title: "x", seller: null, price: 99_000, in_stock: true, source: "hand" });
    let calls = 0;
    const transport = async () => (calls++, new Response(JSON.stringify({ price: 90_000 })));
    const run = (at: string) => pollService(db, { key: "k", field: "price", transport, pause: 0, now: new Date(at) });
    expect([await run("2026-12-19T22:00:00Z"), await run("2026-12-20T10:00:00Z"), await run("2026-12-20T11:00:00Z"), await run("2026-12-21T10:00:00Z")]).toEqual([0, 1, 0, 1]);
    expect(calls).toBe(2);
    expect(ownerRepo(db, alice).alerts().map((a) => a.kind)).toEqual(["rival"]);
    await expect(pollService(db, { key: "k", field: "price", transport: reply(429), pause: 0, now: new Date("2026-12-22T10:00:00Z") })).rejects.toMatchObject({ kind: "limit" });
  });
});
