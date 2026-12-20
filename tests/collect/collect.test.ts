import { beforeEach, describe, expect, it } from "vitest";
import { Halt, Reader, type Transport } from "@/collect/http";
import { asPrice, readProduct, seenNumbers } from "@/collect/page";
import { readRobots } from "@/collect/robots";
import { Collector, follow, want } from "@/collect/run";
import { readCreditAsia, type Shop } from "@/collect/shops";
import { health, offersFor, openMarket, type MarketDb } from "@/collect/store";

const html = (title: string, price: number | string, o: { stock?: string; currency?: string; shown?: string } = {}) =>
  `<html><head><title>${title}</title><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: title, brand: { name: "Samsung" }, sku: "77", offers: { "@type": "Offer", price, priceCurrency: o.currency ?? "UZS", availability: `https://schema.org/${o.stock ?? "InStock"}` } })}</script></head><body><h1>${title}</h1><b>${o.shown ?? String(price).replace(/\B(?=(\d{3})+$)/g, " ")} so'm</b></body></html>`;

describe("robots.txt", () => {
  const r = readRobots("User-agent: *\nDisallow: /search\nDisallow: /*?sort=\nAllow: /search/help$\nCrawl-delay: 10\nSitemap: https://a.uz/s.xml\n\nUser-agent: CCBot\nDisallow: /", "price-collector/1.0");
  it("eng uzun qoida yutadi", () => {
    expect([r.allowed("/product/1"), r.allowed("/search?q=a"), r.allowed("/c?sort=1"), r.allowed("/search/help"), r.allowed("/search/help2")]).toEqual([true, false, false, true, false]);
    expect([r.delay, r.sitemaps]).toEqual([10, ["https://a.uz/s.xml"]]);
  });
  it("bo'sh nom umumiy qoidani bekor qilmaydi, kirill yozilgan qoida ham ishlaydi", () => {
    const b = readRobots("User-agent:\nAllow: /\n\nUser-agent: *\nDisallow: /yopiq\nDisallow: /поиск", "price-collector/1.0");
    expect([b.allowed("/yopiq/1"), b.allowed(new URL("https://a.uz/поиск?q=1").pathname), b.allowed("/a")]).toEqual([false, false, true]);
  });
  it("o'z nomimizga yozilgan qoida umumiysidan ustun", () => {
    expect(readRobots("User-agent: *\nAllow: /\n\nUser-agent: price-collector\nDisallow: /", "price-collector/1.0").allowed("/a")).toBe(false);
  });
});

const site = { hosts: ["dokon.uz"], gap: 0, budget: 50 };
type Page = { status?: number; body?: string; headers?: Record<string, string> };
/** Saqlangan javoblar: tarmoqqa chiqilmaydi. Har so'rov yozib boriladi. */
function recorded(pages: Record<string, Page | ((init: RequestInit) => Page)>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const transport: Transport = async (url, init) => {
    calls.push({ url, init });
    const p = pages[url];
    const { status = 200, body = "", headers = {} } = p === undefined ? { status: url.endsWith("robots.txt") ? 404 : 500 } : typeof p === "function" ? p(init) : p;
    return new Response([204, 304].includes(status) ? null : body, { status, headers });
  };
  return { calls, transport };
}
const nowait = async () => {};

describe("tarmoqqa chiqish", () => {
  it("faqat GET, cookie va kalitsiz", async () => {
    const { calls, transport } = recorded({ "https://dokon.uz/a": { body: "ok" } });
    await new Reader(site, "price-collector/1.0", transport, nowait).get("https://dokon.uz/a");
    for (const { init } of calls) {
      expect(init.method).toBe("GET");
      expect(init.body).toBeUndefined();
      expect(init.credentials).toBe("omit");
      expect(Object.keys(init.headers as object).filter((k) => /cookie|authorization|key|token/i.test(k))).toEqual([]);
    }
  });
  it("begona manzilga ham, begona manzilga yo'naltirilganda ham chiqmaydi", async () => {
    const { calls, transport } = recorded({ "https://dokon.uz/a": { status: 302, headers: { location: "https://boshqa.uz/a" } } });
    const r = new Reader(site, "x", transport, nowait);
    await expect(r.get("https://boshqa.uz/a")).rejects.toThrow(Halt);
    await expect(r.get("http://dokon.uz/a")).rejects.toThrow(Halt);
    await expect(r.get("https://dokon.uz/a")).rejects.toThrow(Halt);
    expect(calls.every((c) => c.url.startsWith("https://dokon.uz/"))).toBe(true);
  });
  it("robots yopgan sahifa so'ralmaydi", async () => {
    const { calls, transport } = recorded({ "https://dokon.uz/robots.txt": { body: "User-agent: *\nDisallow: /yopiq" } });
    await expect(new Reader(site, "x", transport, nowait).get("https://dokon.uz/yopiq/1")).rejects.toMatchObject({ why: "robots" });
    expect(calls).toHaveLength(1);
  });
  it.each([401, 403, 429, 498])("%i kelsa, bitta so'rovdan keyin to'xtaydi", async (status) => {
    const { calls, transport } = recorded({ "https://dokon.uz/a": { status } });
    await expect(new Reader(site, "x", transport, nowait).get("https://dokon.uz/a")).rejects.toMatchObject({ why: "blocked" });
    expect(calls).toHaveLength(2);
  });
  it("odamlikni tekshirish sahifasi 200 bilan kelsa ham to'siq", async () => {
    const { transport } = recorded({ "https://dokon.uz/a": { body: "<title>Just a moment...</title>" } });
    await expect(new Reader(site, "x", transport, nowait).get("https://dokon.uz/a")).rejects.toMatchObject({ why: "blocked" });
  });
  it("robots o'qilmasa, hech narsa so'ralmaydi", async () => {
    const { calls, transport } = recorded({ "https://dokon.uz/robots.txt": { status: 503 } });
    await expect(new Reader(site, "x", transport, nowait).get("https://dokon.uz/a")).rejects.toMatchObject({ why: "down" });
    expect(calls).toHaveLength(1);
  });
  it("oraliq va chegara saqlanadi", async () => {
    const waits: number[] = [];
    const { transport } = recorded({ "https://dokon.uz/robots.txt": { body: "User-agent: *\nCrawl-delay: 7" }, "https://dokon.uz/a": { body: "a" } });
    const r = new Reader({ ...site, gap: 2_000, budget: 3 }, "x", transport, async (ms) => void waits.push(ms));
    await r.get("https://dokon.uz/a");
    await r.get("https://dokon.uz/a");
    expect(waits.every((w) => w > 6_900)).toBe(true);
    await expect(r.get("https://dokon.uz/a")).rejects.toMatchObject({ why: "budget" });
  });
});

describe("sahifadan narx", () => {
  it("tuzilgan yozuvdagi narx ko'rinadigan narx bilan tekshiriladi", () => {
    expect(readProduct(html("Samsung Galaxy A16 8/256GB", 2_990_000))).toMatchObject({ price: 2_990_000, inStock: true, method: "jsonld+text", brand: "Samsung" });
    expect(readProduct(html("Samsung Galaxy A16", 2_990_000, { shown: "3 100 000" })).method).toBe("jsonld");
    expect(readProduct(html("Samsung Galaxy A16", 2_990_000, { stock: "OutOfStock" })).inStock).toBe(false);
  });
  it("boshqa valyuta va buzilgan sahifa narx bermaydi", () => {
    expect(() => readProduct(html("A", 300, { currency: "USD" }))).toThrow(Halt);
    expect(() => readProduct("<html><body>1 000 000 so'm</body></html>")).toThrow(Halt);
    expect(() => readProduct(html("A", 0))).toThrow(Halt);
  });
  it("CreditAsia: tovar yozuvi yo'q sahifada to'liq to'lovdagi narx olinadi, oylik to'lov emas", () => {
    const page = (more = "") => `<h1>Сумка home&amp;you BASIC</h1><div>Рассрочка <b>11&nbsp;884</b> сум</div><span class="ca_product_price_current"><b>109&nbsp;700</b> <small>сум</small></span>${more}`;
    expect(readCreditAsia(page())).toMatchObject({ title: "Сумка home&you BASIC", price: 109_700, inStock: true, method: "text" });
    expect(readCreditAsia(page('<div class="block-not-available-text">Нет в наличии</div>')).inStock).toBe(false);
    expect(readCreditAsia(html("Чайник", 250_000))).toMatchObject({ title: "Чайник", price: 250_000, method: "jsonld+text" });
    expect(() => readCreditAsia("<h1>Сумки</h1>")).toThrow(/shape/);
  });
  it("tiyinli va g'alati son yaxlitlanmaydi", () => {
    expect([asPrice("2 990 000"), asPrice(4_563_127.5), asPrice(-5), asPrice("bepul"), asPrice("1e9999")]).toEqual([2_990_000, null, null, null, null]);
    expect(seenNumbers("<p>2&nbsp;990&nbsp;000</p><script>5 000 000</script>").has(2_990_000)).toBe(true);
  });
});

const shop: Shop = { ...site, id: "dokon", sitemap: "https://dokon.uz/s.xml", maps: /\/goods\d\.xml$/, goods: /^https:\/\/dokon\.uz\/p\/[^/?]+$/, read: readProduct };
const map = (...slugs: string[]) => `<urlset>${slugs.map((s) => `<url><loc>https://dokon.uz/p/${s}</loc><lastmod>2026-12-01</lastmod></url>`).join("")}</urlset>`;
const PAGES = {
  "https://dokon.uz/s.xml": { body: "<sitemapindex><sitemap><loc>https://dokon.uz/goods1.xml</loc></sitemap><sitemap><loc>https://dokon.uz/blog.xml</loc></sitemap></sitemapindex>" },
  "https://dokon.uz/goods1.xml": { body: map("smartfon-samsung-galaxy-a16-8-256gb-black", "chehol-dlya-samsung-galaxy-a16", "smartfon-samsung-galaxy-a36-8-256gb") },
  "https://dokon.uz/p/smartfon-samsung-galaxy-a16-8-256gb-black": { body: html("Смартфон Samsung Galaxy A16 8/256GB Black", 2_990_000), headers: { etag: '"a"' } },
};

describe("to'liq yurish", () => {
  let db: MarketDb;
  beforeEach(() => { db = openMarket(":memory:"); });
  const go = (pages: Parameters<typeof recorded>[0], at = "2026-12-19T05:00:00Z") => {
    const net = recorded(pages);
    return { ...net, run: () => new Collector({ db, shop, agent: "x", transport: net.transport, wait: nowait, now: () => new Date(at) }).run() };
  };
  it("nomi bo'yicha aynan shu tovarni topadi, g'ilof va boshqa modelni ochmaydi", async () => {
    want(db, ["Samsung Galaxy A16 8/256 GB"], new Date("2026-12-19T04:00:00Z"));
    const g = go(PAGES);
    expect(await g.run()).toBe("done");
    expect(g.calls.map((c) => c.url)).not.toContain("https://dokon.uz/blog.xml");
    expect(g.calls.filter((c) => c.url.includes("/p/"))).toHaveLength(1);
    const [o] = offersFor(db, "Samsung Galaxy A16 8/256 GB");
    expect(o).toMatchObject({ source: "dokon", price: 2_990_000, url: "https://dokon.uz/p/smartfon-samsung-galaxy-a16-8-256gb-black", seen_at: "2026-12-19T05:00:00.000Z", method: "jsonld+text", days: [{ day: "2026-12-19", last: 2_990_000 }] });
    expect(o!.score).toBeGreaterThanOrEqual(80);
  });
  it("ertasiga shartli so'rov ketadi, 304 ham yangi kun sanaladi, narx o'zgarsa eskisi saqlanadi", async () => {
    want(db, ["Samsung Galaxy A16 8/256 GB"], new Date("2026-12-19T04:00:00Z"));
    await go(PAGES).run();
    const url = "https://dokon.uz/p/smartfon-samsung-galaxy-a16-8-256gb-black";
    const second = go({ [url]: (init) => ((init.headers as Record<string, string>)["If-None-Match"] === '"a"' ? { status: 304 } : { status: 500 }) }, "2026-12-20T05:00:00Z");
    expect(await second.run()).toBe("done");
    expect(offersFor(db, "Samsung Galaxy A16 8/256 GB")[0]).toMatchObject({ price: 2_990_000, prev: null, seen_at: "2026-12-20T05:00:00.000Z" });
    await go({ [url]: { body: html("Смартфон Samsung Galaxy A16 8/256GB Black", 2_790_000) } }, "2026-12-21T05:00:00Z").run();
    expect(offersFor(db, "Samsung Galaxy A16 8/256 GB")[0]).toMatchObject({ price: 2_790_000, prev: 2_990_000, changed_at: "2026-12-21T05:00:00.000Z", days: [{ last: 2_990_000 }, { last: 2_990_000 }, { last: 2_790_000 }] });
  });
  it("to'siq qo'yilsa, manba o'zi to'xtaydi va keyin ham so'ramaydi; oxirgi narx vaqti bilan qoladi", async () => {
    want(db, ["Samsung Galaxy A16 8/256 GB"], new Date("2026-12-19T04:00:00Z"));
    await go(PAGES).run();
    expect(await go({ "https://dokon.uz/p/smartfon-samsung-galaxy-a16-8-256gb-black": { status: 403 } }, "2026-12-20T05:00:00Z").run()).toBe("blocked");
    const third = go(PAGES, "2026-12-21T05:00:00Z");
    expect(await third.run()).toBe("blocked");
    expect(third.calls).toEqual([]);
    expect(offersFor(db, "Samsung Galaxy A16 8/256 GB")[0]).toMatchObject({ price: 2_990_000, seen_at: "2026-12-19T05:00:00.000Z" });
    expect(health(db, new Date("2026-12-21T05:00:00Z"))[0]).toMatchObject({ id: "dokon", stop: "blocked", offers: 1, failed: 0 });
  });
  it("sahifalar shakli o'zgarsa, manba to'xtaydi", async () => {
    const names = Array.from({ length: 6 }, (_, i) => `Samsung VC${i}5K4130HG`);
    want(db, names, new Date("2026-12-19T04:00:00Z"));
    const slugs = names.map((n) => n.toLowerCase().replace(" ", "-"));
    const pages = Object.fromEntries(slugs.map((s) => [`https://dokon.uz/p/${s}`, { body: "<html><body>yangi dizayn</body></html>" }]));
    expect(await go({ ...pages, "https://dokon.uz/s.xml": PAGES["https://dokon.uz/s.xml"], "https://dokon.uz/goods1.xml": { body: map(...slugs) } }).run()).toBe("shape");
    expect(health(db)[0]!.stopped_at).not.toBeNull();
    // Shu kuni qayta so'ralmaydi, ertasiga o'zi uriniladi va tuzalgan bo'lsa davom etadi.
    const soon = go(PAGES, "2026-12-19T12:00:00Z");
    expect([await soon.run(), soon.calls.length]).toEqual(["blocked", 0]);
    expect(await go(PAGES, "2026-12-20T05:00:00Z").run()).toBe("done");
    expect(health(db)[0]!.stopped_at).toBeNull();
  });
  it("bir nechta bo'sh sahifa butun do'konni to'xtatmaydi: tanish sahifa bilan tekshiriladi", async () => {
    want(db, ["Samsung Galaxy A16 8/256 GB"], new Date("2026-12-19T04:00:00Z"));
    await go(PAGES).run();
    const names = Array.from({ length: 6 }, (_, i) => `Samsung VC${i}5K4130HG`), slugs = names.map((n) => n.toLowerCase().replace(" ", "-"));
    want(db, names, new Date("2026-12-27T04:00:00Z"));
    const site = { ...PAGES, ...Object.fromEntries(slugs.map((s) => [`https://dokon.uz/p/${s}`, { body: "<html>bo'sh</html>" }])), "https://dokon.uz/goods1.xml": { body: map("smartfon-samsung-galaxy-a16-8-256gb-black", ...slugs) } };
    const g = go(site, "2026-12-27T05:00:00Z");
    expect(await g.run()).toBe("done");
    expect(health(db)[0]!.stopped_at).toBeNull();
    // Bo'sh sahifalar bir hafta eslab qolinadi.
    const next = go(site, "2026-12-31T05:00:00Z");
    await next.run();
    expect(next.calls.filter((c) => slugs.some((s) => c.url.endsWith(s)))).toEqual([]);
  });
  it("sotilib bo'lgan tovar bo'lim sahifasiga yo'naltirilsa, do'kon to'xtamaydi", async () => {
    const names = Array.from({ length: 7 }, (_, i) => `Samsung VC${i}5K4130HG`), slugs = names.map((n) => n.toLowerCase().replace(" ", "-"));
    want(db, names, new Date("2026-12-19T04:00:00Z"));
    const moved = Object.fromEntries(slugs.map((s) => [`https://dokon.uz/p/${s}`, { status: 301, headers: { location: "/bolim/" } }]));
    const g = go({ ...PAGES, ...moved, "https://dokon.uz/bolim/": { body: "<html>Bo'lim</html>" }, "https://dokon.uz/goods1.xml": { body: map(...slugs) } });
    expect(await g.run()).toBe("done");
    expect(g.calls.filter((c) => c.url.endsWith("/bolim/"))).toHaveLength(7);
    expect(health(db)[0]!.stopped_at).toBeNull();
  });
  it("odam bergan yaroqsiz havolalar manbani to'xtatmaydi va yaxshi sahifani o'qishga xalaqit bermaydi", async () => {
    const bad = Array.from({ length: 7 }, (_, i) => `https://dokon.uz/p/a-yoq-${i}`);
    const good = "https://dokon.uz/p/smartfon-samsung-galaxy-a16-8-256gb-black";
    follow(db, [...bad, good], new Date("2026-12-19T04:00:00Z"));
    const pages = { ...PAGES, ...Object.fromEntries(bad.map((u, i) => [u, i < 5 ? { body: "<html>maqola</html>" } : { status: 500 }])) };
    expect(await go(pages).run()).toBe("done");
    expect(health(db)[0]).toMatchObject({ stopped_at: null, stop: null });
    expect(db.prepare("SELECT price FROM offers WHERE url = ?").get(good)).toEqual({ price: 2_990_000 });
    // Yaroqsiz havola har navbatda emas, kuniga bir marta so'raladi.
    const soon = go(pages, "2026-12-19T09:00:00Z");
    await soon.run();
    expect(soon.calls.filter((c) => bad.includes(c.url))).toEqual([]);
  });
  it("o'lgan sahifalar navbat oxiriga o'tadi va manbani qayta-qayta to'xtatmaydi", async () => {
    const urls = Array.from({ length: 6 }, (_, i) => `https://dokon.uz/p/t-${i}`);
    follow(db, urls, new Date("2026-12-19T04:00:00Z"));
    const all = Object.fromEntries(urls.map((u, i) => [u, { body: html(`Samsung VC${i}5K4130HG`, 900_000 + i * 1_000) }]));
    const base = { "https://dokon.uz/s.xml": PAGES["https://dokon.uz/s.xml"], "https://dokon.uz/goods1.xml": PAGES["https://dokon.uz/goods1.xml"] };
    expect(await go({ ...base, ...all }).run()).toBe("done");
    // Kuniga bittadan sahifa o'ladi. Har biri bir marta sanaladi, shuning uchun beshinchi kuni ham manba ishlaydi.
    for (let d = 1; d <= 6; d++) {
      const pages = { ...base, ...all, ...Object.fromEntries(urls.slice(0, Math.min(d, 5)).map((u) => [u, { body: "<html>yo'q</html>" }])) };
      expect(await go(pages, `2026-12-${19 + d}T06:00:00Z`).run()).toBe("done");
    }
    expect(health(db, new Date("2026-12-25T06:00:00Z"))[0]!.stopped_at).toBeNull();
  });
  it("sayt qoidasi ochilmasa, navbat birinchi so'rovdayoq tugaydi", async () => {
    follow(db, Array.from({ length: 8 }, (_, i) => `https://dokon.uz/p/t-${i}`), new Date("2026-12-19T04:00:00Z"));
    db.prepare("INSERT OR IGNORE INTO sources (id) VALUES ('dokon')").run();
    db.prepare("UPDATE sources SET listed_at = '2026-12-19T04:00:00Z' WHERE id = 'dokon'").run();
    const g = go({ "https://dokon.uz/robots.txt": { status: 503 } });
    expect(await g.run()).toBe("down");
    expect(g.calls).toHaveLength(1);
  });
  it("uchta sahifa ketma-ket ochilmasa, navbat to'xtaydi", async () => {
    const names = Array.from({ length: 5 }, (_, i) => `Samsung VC${i}5K4130HG`);
    want(db, names, new Date("2026-12-19T04:00:00Z"));
    const g = go({ "https://dokon.uz/s.xml": PAGES["https://dokon.uz/s.xml"], "https://dokon.uz/goods1.xml": { body: map(...names.map((n) => n.toLowerCase().replace(" ", "-"))) } });
    expect(await g.run()).toBe("down");
    expect(g.calls.filter((c) => c.url.includes("/p/"))).toHaveLength(3);
  });
  it("sayt ochilmasa, narx o'chmaydi va manba ertaga yana uriniladi", async () => {
    expect(await go({}).run()).toBe("down");
    expect(health(db)[0]).toMatchObject({ stop: "down", stopped_at: null });
  });
});
