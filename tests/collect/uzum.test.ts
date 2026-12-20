import { beforeEach, describe, expect, it } from "vitest";
import { context, run } from "@/analysis";
import { show } from "@/analysis/arrange";
import { around } from "@/analysis/shared";
import { Halt, Reader, type Transport } from "@/collect/http";
import { readDemand, readVariants } from "@/collect/page";
import { Collector, follow, own, want } from "@/collect/run";
import { SHOPS } from "@/collect/shops";
import { haulOf, health, offersFor, offersOn, openMarket, peersFor, queueOf, takeHaul, type MarketDb } from "@/collect/store";
import { openDb } from "@/db";
import { ownerRepo, userByTelegram } from "@/db/repo";
import { translator } from "@/i18n";
import { SNAPSHOT } from "@/market";
import { RATES } from "@/market/cbu";
import { kinBoard, kinReader, kinStanding } from "@/server/kin";
import { demandOf, offersOf, searchTitle, trade } from "@/server/offers";
import { importTable } from "@/sync/table";
import { testContext } from "../fixtures/shop";

const uzum = { ...SHOPS.find((s) => s.id === "uzum")!, gap: 0 };
const nowait = async () => {};
type Kind = [sku: number, name: string, price: number, stock?: boolean];
/** Haqiqiy sahifa tuzilishi: bitta ProductGroup, har turi o'z narxi bilan. */
const page = (id: number, slug: string, seller: string, kinds: Kind[], reviews = 10) => {
  const url = `https://uzum.uz/ru/product/${slug}-${id}`;
  const graph = [{ "@type": "ProductGroup", name: kinds[0]![1], url, image: Array.from({ length: (id % 5) + 1 }, (_, i) => `https://images.uzum.uz/rasm${id}n${i}/original.jpg`), aggregateRating: { "@type": "AggregateRating", reviewCount: reviews }, hasVariant: kinds.map(([sku, name, price, stock = true]) => ({ "@type": "Product", sku: String(sku), name, url: `${url}?skuId=${sku}`, offers: { "@type": "Offer", url: `${url}?skuId=${sku}`, priceCurrency: "UZS", price, availability: `https://schema.org/${stock ? "InStock" : "OutOfStock"}`, seller: { "@type": "Organization", name: seller } } })) }];
  return { url, html: `<html><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script><body>${kinds[0]![2]}</body></html>` };
};
const A16 = page(101, "smartfon-samsung-galaxy-a16", "TechnoShop", [[1, "Смартфон Samsung Galaxy A16 4/128 ГБ", 2_100_000], [2, "Смартфон Samsung Galaxy A16 8/256 ГБ", 2_990_000]], 57);
const OTHER = page(102, "samsung-galaxy-a16-8-256gb-qora", "Mobile Plus", [[5, "Samsung Galaxy A16 8/256 ГБ чёрный", 2_950_000]]);
const CASE = page(103, "chehol-dlya-samsung-galaxy-a16", "Chexol", [[9, "Чехол для Samsung Galaxy A16", 30_000]]);
const withDemand = (p: { url: string; html: string }, orders: string, rating: unknown) => ({ url: p.url, html: p.html.replace('"reviewCount"', `"ratingValue":${JSON.stringify(rating)},"reviewCount"`).replace("<body>", `<body><span data-test-id="text__product-orders">${orders}</span><p data-test-id="text__product-banner">24 человека купили на этой неделе</p>`) });
const urls = (list: { url: string }[]) => `<urlset>${list.map((p) => `<url><loc>${p.url}?skuId=1</loc></url><url><loc>${p.url}?skuId=2</loc></url>`).join("")}</urlset>`;

/** Mehmon cookie'si bo'lmasa, sayt avval uni beradigan manzilga yuboradi. */
function site(pages: { url: string; html: string }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const transport: Transport = async (url, init) => {
    calls.push({ url, init });
    const h = init.headers as Record<string, string>;
    if (url === "https://uzum.uz/robots.txt") return new Response("User-agent: *\nDisallow: /product/\nDisallow: /ru/search\nDisallow: /ru/api");
    if (url.endsWith("sitemap.xml")) return new Response("<sitemapindex><sitemap><loc>https://uzum.uz/ru/sitemaps/categories.xml</loc></sitemap><sitemap><loc>https://uzum.uz/ru/sitemaps/products_0.xml</loc></sitemap></sitemapindex>");
    if (url.endsWith("products_0.xml")) return new Response(urls(pages));
    if (url.startsWith("https://id.uzum.uz/")) return new Response(null, { status: 303, headers: [["location", new URL(url).searchParams.get("redirectUrl")!], ["set-cookie", "mehmon=bir; Domain=uzum.uz; Path=/; HttpOnly"]] });
    const p = pages.find((x) => url.split("?")[0] === x.url);
    if (!p) return new Response(null, { status: 404 });
    if (!h.Cookie?.includes("mehmon=bir")) return new Response(null, { status: 302, headers: { location: `https://id.uzum.uz/api/auth/redirect?redirectUrl=${encodeURIComponent(url)}` } });
    return new Response(p.html);
  };
  return { calls, transport };
}

describe("Uzumning ochiq sahifalari", () => {
  let db: MarketDb;
  beforeEach(() => { db = openMarket(":memory:"); });
  const go = (pages: { url: string; html: string }[], at: string) => { const s = site(pages); return { ...s, run: () => new Collector({ db, shop: uzum, agent: "price-collector/1.0", transport: s.transport, wait: nowait, now: () => new Date(at) }).run() }; };

  it("har turi o'z narxi, sotuvchisi va sharhlari bilan o'qiladi, boshqa valyuta va bo'sh sahifa o'tmaydi", () => {
    expect(readVariants(A16.html).map((x) => [x.url.split("?")[1], x.offer.price, x.offer.seller, x.offer.reviews, x.offer.method])).toEqual([["skuId=1", 2_100_000, "TechnoShop", 57, "jsonld+text"], ["skuId=2", 2_990_000, "TechnoShop", 57, "jsonld"]]);
    expect(() => readVariants(A16.html.replaceAll("UZS", "USD"))).toThrow(Halt);
    expect(() => readVariants("<html>yangi dizayn</html>")).toThrow(/shape/);
  });
  it("buyurtma soni, haftalik xaridor va reyting sahifada yozilganidek olinadi, yozilmagani nol emas, noma'lum", () => {
    const at = (orders: string, ...banners: string[]) => readDemand(`<span data-test-id="text__product-orders" class="a"><!--[-->${orders}<!--]--></span>${banners.map((b) => `<p class="x" data-test-id="text__product-banner">${b}</p>`).join("")}`);
    expect(at("1 заказ")).toEqual({ orders: 1, week: null });
    expect(at("6 заказов", "В корзине у 366 человек", "24 человека купили на этой неделе")).toEqual({ orders: 6, week: 24 });
    expect(at("900+ заказов", "Остался последний").orders).toBe(900);
    expect(at("1\u00A0000+ заказов", "6 человек купили на этой неделе")).toEqual({ orders: 1_000, week: 6 });
    expect(at("Нет заказов")).toEqual({ orders: null, week: null });
    expect(readDemand(A16.html)).toEqual({ orders: null, week: null });
    const rated = (v: unknown) => readVariants(withDemand(A16, "900+ заказов", v).html)[0]!.offer;
    expect(rated("4.7")).toMatchObject({ orders: 900, rating: 47 });
    expect([rated("0").rating, rated("99").rating, rated("x").rating]).toEqual([null, null, null]);
  });
  it("talab kunma-kun yoziladi, serverga o'tadi va tahlilda kimdan ko'p olinayotgani chiqadi", async () => {
    const title = "Samsung Galaxy A16 8/256 GB";
    want(db, [title], new Date("2026-12-19T04:00:00Z"));
    await go([withDemand(A16, "900+ заказов", "4.7"), withDemand(OTHER, "6 заказов", "5")], "2026-12-19T05:00:00Z").run();
    const server = openMarket(":memory:");
    want(server, [title], new Date("2026-12-19T04:00:00Z"));
    takeHaul(server, JSON.parse(JSON.stringify(haulOf(db, ["uzum"], "2026-12-19T00:00:00Z"))));
    expect(server.prepare("SELECT orders, week, reviews FROM offer_days ORDER BY orders DESC LIMIT 1").get()).toEqual({ orders: 900, week: 24, reviews: 57 });
    expect(demandOf(() => server)({ url: `${A16.url}?skuId=2`, external_product: 101, external_sku: 2 })).toEqual({ orders: 900, week: 24, rating: 47, reviews: 57 });
    const base = testContext("uz", SNAPSHOT, RATES, {}, new Date("2026-12-19T09:00:00Z"));
    const p = { ...base.products[0]!, title, variant: null, price: 2_960_000, sold_all: 41 };
    const { view: _, ...rest } = base;
    const r = run("talab", context({ ...rest, products: [p], rivals: [], offers: (x) => offersOf(x, [], () => server).list }));
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ tone: "ok", cells: { leader: "TechnoShop, Uzum", orders: 900, week: 24, stars: 47, leaderPrice: 2_990_000, soldAll: 41 } });
    expect(r.sources).toEqual(["uzum"]);
    expect(show(translator("uz"), "orders", 900)).toBe("900+");
    expect(show(translator("uz"), "orders", 6)).toBe("6");
  });
  it("o'zini yashirmaydi: faqat GET, o'z nomi, mehmon cookie'si bir marta olinadi, yopiq manzil so'ralmaydi", async () => {
    const s = site([A16, OTHER]);
    const r = new Reader(uzum, "price-collector/1.0", s.transport, nowait);
    await r.get(A16.url);
    await r.get(OTHER.url);
    expect(s.calls.map((c) => new URL(c.url).hostname + new URL(c.url).pathname.slice(0, 9))).toEqual(["uzum.uz/robots.t", "uzum.uz/ru/produ", "id.uzum.uz/api/auth", "uzum.uz/ru/produ", "uzum.uz/ru/produ"].map((x) => expect.stringContaining(x.slice(0, 14))));
    for (const { init } of s.calls) {
      expect(init.method).toBe("GET");
      expect((init.headers as Record<string, string>)["User-Agent"]).toBe("price-collector/1.0");
      expect(Object.keys(init.headers as object).filter((k) => /authorization|origin|referer|x-iid|client-name/i.test(k))).toEqual([]);
    }
    await expect(r.get("https://uzum.uz/ru/search?query=a")).rejects.toMatchObject({ why: "robots" });
    await expect(r.get("https://graphql.uzum.uz/")).rejects.toMatchObject({ why: "robots" });
  });
  it("ro'yxatda bir tovar bitta sahifa, mos turi topiladi, boshqa hajmi va g'ilof kirmaydi", async () => {
    want(db, ["Samsung Galaxy A16 8/256 GB"], new Date("2026-12-19T04:00:00Z"));
    expect(await go([A16, OTHER, CASE], "2026-12-19T05:00:00Z").run()).toBe("done");
    expect(health(db)[0]).toMatchObject({ id: "uzum", pages: 3, stopped_at: null });
    expect(offersFor(db, "Samsung Galaxy A16 8/256 GB").filter((o) => o.score >= 80).map((o) => [o.seller, o.price, o.product, o.sku])).toEqual([["Mobile Plus", 2_950_000, 102, 5], ["TechnoShop", 2_990_000, 101, 2]]);
  });
  it("ertasiga bitta sahifa bir marta o'qiladi, olib tashlangan turi yo'qoladi", async () => {
    want(db, ["Samsung Galaxy A16 8/256 GB"], new Date("2026-12-19T04:00:00Z"));
    await go([A16], "2026-12-19T05:00:00Z").run();
    const less = page(101, "smartfon-samsung-galaxy-a16", "TechnoShop", [[2, "Смартфон Samsung Galaxy A16 8/256 ГБ", 2_800_000]]);
    const same = go([less], "2026-12-19T18:59:00Z");
    await same.run();
    expect(same.calls.filter((c) => c.url.startsWith(A16.url))).toHaveLength(0);
    const second = go([less], "2026-12-19T19:01:00Z");
    expect(await second.run()).toBe("done");
    expect(second.calls.filter((c) => c.url.startsWith(A16.url)).length).toBeLessThanOrEqual(2);
    expect(offersOn(db, "uzum", A16.url).map((o) => [o.sku, o.price, o.prev])).toEqual([[2, 2_800_000, 2_990_000]]);
  });
  it("boshqa kompyuterda yig'ilgani serverga o'tadi: faqat kerakli narxlar, eskisi yangisini bosmaydi", async () => {
    const server = openMarket(":memory:");
    want(server, ["Samsung Galaxy A16 8/256 GB"], new Date("2026-12-19T04:00:00Z"));
    server.prepare("INSERT INTO sources (id, stopped_at, stop) VALUES ('uzum', '2026-12-18T00:00:00Z', 'blocked')").run();
    const q = queueOf(server);
    want(db, q.wants, new Date("2026-12-19T04:30:00Z"));
    follow(db, q.links);
    await go([A16, OTHER, CASE], "2026-12-19T05:00:00Z").run();
    const haul = JSON.parse(JSON.stringify(haulOf(db, ["uzum"], "2026-12-19T00:00:00Z")));
    expect(JSON.stringify(haul)).not.toMatch(/mehmon|cookie/i);
    expect(haul.offers.map((o: { title: string }) => o.title).join()).not.toMatch(/Чехол/);
    want(server, ["Yig'ishdan keyin qo'shilgan tovar 7"], new Date("2026-12-19T05:30:00Z"));
    expect(takeHaul(server, haul)).toBe(haul.offers.length);
    expect((server.prepare("SELECT w.title FROM looks l JOIN wants w ON w.id = l.want WHERE l.source = 'uzum'").all() as { title: string }[]).map((x) => x.title)).toEqual(["Samsung Galaxy A16 8/256 GB"]);
    expect(takeHaul(server, haul)).toBe(0);
    expect(offersFor(server, "Samsung Galaxy A16 8/256 GB").filter((o) => o.score >= 80)).toHaveLength(2);
    expect(health(server)[0]).toMatchObject({ id: "uzum", pages: 3, stopped_at: null, read_at: "2026-12-19T05:00:00.000Z" });
  });
  it("o'z tovari raqobatchi bo'lib chiqmaydi, ikki sotuvchi ikki raqobatchi sanaladi", async () => {
    const title = { title: "Samsung Galaxy A16 8/256 GB", variant: null, price: 3_000_000 };
    want(db, [searchTitle(title)], new Date("2026-12-19T04:00:00Z"));
    await go([A16, OTHER], "2026-12-19T05:00:00Z").run();
    const view = (p: object = {}) => offersOf({ ...title, ...p }, [], () => db).list.filter((o) => o.same);
    expect(view().map((o) => o.shop)).toEqual(["Mobile Plus, Uzum", "TechnoShop, Uzum"]);
    expect(view({ marketplace: "uzum", external_product: 102 }).map((o) => o.shop)).toEqual(["TechnoShop, Uzum"]);
    const now = new Date("2026-12-19T09:00:00Z");
    const { view: _, ...c } = testContext("uz", SNAPSHOT, RATES, {}, now);
    const p = c.products[0]!;
    const own = context({ ...c, rivals: [], offers: (x) => (x.id === p.id ? view() : []) });
    expect(around(own, p)).toMatchObject({ count: 2, low: 2_950_000, from: ["uzum"] });
    expect(run("orin", own).sources).toEqual(["uzum"]);
  });
  it("sotuvchi qo'lda qo'shgan Uzum raqobatchisining narxi ham o'zi yangilanadi", async () => {
    const main = openDb(":memory:");
    const id = userByTelegram(main, 5).id;
    const repo = (at = "2026-12-18T05:00:00Z") => ownerRepo(main, id, () => at);
    const shop = repo().addTableShop({ marketplace: "other", name: "Do'kon", commission: 1_000, delivery: 9_000 });
    importTable(main, id, shop, [{ code: "A", title: "Telefon", variant: null, price: 3_000_000, cost: 2_000_000, stock: 1, sold: 1, commission: null, delivery: null }], { now: new Date("2026-12-18T05:00:00Z") });
    const rival = repo().addRival(repo().products()[0]!.id, { external_product: 101, external_sku: 2, url: "https://uzum.uz/uz/product/smartfon-samsung-galaxy-a16-101?skuId=2", title: "A16", seller: null, price: 3_100_000, in_stock: true, source: "hand" })!;
    trade(main, db, new Date("2026-12-19T04:00:00Z"));
    expect(queueOf(db).links).toContain(A16.url);
    await go([A16], "2026-12-19T05:00:00Z").run();
    expect(trade(main, db, new Date("2026-12-19T06:00:00Z"))).toBe(1);
    expect(repo("2026-12-19T06:00:00Z").rival(rival)).toMatchObject({ price: 2_990_000, prev: 3_100_000, seller: "TechnoShop", source: "market" });
  });

  describe("o'xshash tovarlar", () => {
    const kinds = (id: number, slug: string, seller: string, title: string, price: number, orders: string, reviews = 10) => withDemand(page(id, slug, seller, [[id * 10, title, price]], reviews), orders, "4.8");
    const mine = withDemand(page(201, "zhenskij-sharf-palantin-myagkij", "Meniki", [[2010, "Женский шарф палантин мягкий Синий", 94_000], [2011, "Женский шарф палантин мягкий Белый", 94_000, false]]), "50+ заказов", "4.7");
    const others = [
      kinds(202, "sharf-palantin-kashemir", "Birinchi", "Шарф палантин кашемир", 80_000, "300+ заказов", 60),
      kinds(203, "sharf-palantin-zhenskij", "Ikkinchi", "Шарф палантин женский", 84_000, "200+ заказов", 40),
      kinds(204, "palantin-sharf-platok", "Uchinchi", "Палантин шарф платок", 120_000, "9 заказов"),
      kinds(205, "sharf-palantin-teplyj", "To'rtinchi", "Шарф палантин тёплый", 110_000, "5 заказов"),
      kinds(206, "sharf-palantin-v-kletku", "Meniki", "Шарф палантин в клетку", 70_000, "900+ заказов"),
      kinds(207, "sharf-palantin-muzhskoj", "Beshinchi", "Шарф палантин мужской", 70_000, "700+ заказов"),
    ];
    const at = "2026-12-19T05:00:00Z";
    const read = async () => {
      own(db, [201], new Date("2026-12-19T04:00:00Z"));
      const s = go([mine, ...others, CASE], at);
      expect(await s.run()).toBe("done");
      return s;
    };
    const base = () => testContext("uz", SNAPSHOT, RATES, {}, new Date("2026-12-19T06:00:00Z"));
    const good = (price = 94_000) => ({ ...base().products[0]!, title: "Ayollar sharfi", variant: "Ko'k", price, external_product: 201, cost: null, uzum_cost: null, sold30: 12, sold_all: null });

    it("o'z sahifasi va o'xshashlari o'qiladi: o'z do'koni, erkaklarniki va g'ilof kirmaydi", async () => {
      const s = await read();
      const { looked, list } = peersFor(db, 201);
      expect(looked).not.toBeNull();
      expect(list.map((x) => x.product).sort()).toEqual([202, 203, 204, 205]);
      expect(s.calls.some((c) => c.url.startsWith(CASE.url) || c.url.includes("muzhskoj"))).toBe(false);
      // Shu kuni yana yurilsa, hech bir sahifa qayta ochilmaydi.
      const again = go([mine, ...others], "2026-12-19T09:00:00Z");
      await again.run();
      expect(again.calls.filter((c) => c.url.includes("/ru/product/") && !c.url.includes("id.uzum"))).toEqual([]);
    });
    it("hali qidirilmagan tovar navbatda birinchi: so'rov chegarasi yangi sotuvchini kuttirib qo'ymaydi", async () => {
      own(db, [201, 208], new Date("2026-12-19T04:00:00Z"));
      db.prepare("UPDATE owns SET looked_at = '2026-12-18T05:00:00Z' WHERE product = 201").run();
      const s = go([mine, ...others, kinds(208, "kovrik-pridvernyj", "Meniki", "Коврик придверный", 50_000, "5 заказов"), kinds(209, "kovrik-pridvernyj-rezinovyj", "Oltinchi", "Коврик придверный резиновый", 45_000, "80+ заказов")], at);
      expect(await s.run()).toBe("done");
      const first = (slug: string) => s.calls.findIndex((c) => c.url.includes(slug));
      expect(first("kovrik-pridvernyj-rezinovyj-209")).toBeGreaterThan(-1);
      expect(first("kovrik-pridvernyj-rezinovyj-209")).toBeLessThan(first("sharf-palantin-kashemir-202"));
    });
    it("boshqa kompyuterdan serverga raqam bilan o'tadi, sahifadagi tahlilning hammasi shundan chiqadi", async () => {
      const server = openMarket(":memory:");
      own(server, [201], new Date("2026-12-19T04:00:00Z"));
      expect(queueOf(server).owns).toEqual([201]);
      await read();
      takeHaul(server, JSON.parse(JSON.stringify(haulOf(db, ["uzum"], "2026-12-19T00:00:00Z"))));
      const p = good(), kin = kinReader([p], new Date("2026-12-19T06:00:00Z"), () => server);
      const v = kin(p)!;
      expect(v.own).toMatchObject({ orders: 50, kinds: 2, out: 1 });
      // Yo'lda birorta belgi tushib qolmaydi: kompyuterdagi tahlil serverdagisi bilan bir xil.
      const local = kinReader([p], new Date("2026-12-19T06:00:00Z"), () => db)(p)!;
      expect(v.own!.photos).toBeGreaterThan(0);
      expect(v.own!.image).toBe("https://images.uzum.uz/rasm201n0/t_product_540_low.jpg");
      expect(v.found).toEqual(local.found);
      expect(v.list.map(({ id: _, ...o }) => o)).toEqual(local.list.map(({ id: _, ...o }) => o));
      expect(v.found).toMatchObject({ known: 4, leaders: 2, place: 3, topOrders: 250, first: "stock" });
      expect(v.list.map((o) => [o.shop, o.orders])).toEqual([["Birinchi, Uzum", 300], ["Ikkinchi, Uzum", 200], ["Uchinchi, Uzum", 9], ["To'rtinchi, Uzum", 5]]);

      const { view: _, ...rest } = base();
      const c = context({ ...rest, products: [p], rivals: [], offers: () => [], kin });
      expect(run("omil", c).rows[0]).toMatchObject({ tone: "attention", cells: { ownOrders: 50, kinOrders: 250, price: 94_000, kinPrice: 82_000 } });
      expect(run("orin", c).rows[0]).toMatchObject({ note: "oʻxshashlari boʻyicha", cells: { low: 80_000, mid: 97_000, high: 120_000, shops: 4, cheaper: 2 } });
      expect(run("talab", c).rows[0]).toMatchObject({ note: "oʻxshash tovar boʻyicha", cells: { leader: "Birinchi, Uzum", orders: 300, ownOrders: 50, soldAll: null } });
      // Tannarx yozilmagan bo'lsa ham ko'pi bilan qanchaga olish mumkinligi chiqadi.
      expect(Number(run("xarid", c).rows[0]!.cells.maxcost)).toBeGreaterThan(0);

      const b = kinBoard([{ ...p, active: 1 }], kin);
      expect(b.goods[0]).toMatchObject({ shop: "Birinchi", orders: 300, week: 24, price: 80_000, gap: 1_750, yours: { price: 94_000, orders: 50 } });
      expect(b.shops.map((x) => [x.name, x.orders, x.goods])).toEqual([["Birinchi", 300, 1], ["Ikkinchi", 200, 1], ["Uchinchi", 9, 1], ["To'rtinchi", 5, 1]]);
      const all = kinStanding([{ ...p, active: 1 }], kin)!;
      expect(all).toMatchObject({ goods: 1, leads: 0, peers: 4 });
      // Har omilda orqada, teng va oldindagilar yig'indisi solishtirilgan tovarlardan oshmaydi.
      for (const f of all.factors) expect(f.behind + f.even + f.ahead, f.id).toBe(1);
      expect(all.factors.find((f) => f.id === "price")).toMatchObject({ behind: 1, ahead: 0 });
      expect(kinStanding([], kin)).toBeNull();
      // Bir haftadan eskisi solishtirilmaydi.
      expect(kinReader([p], new Date("2026-12-30T06:00:00Z"), () => server)(p)!.list).toEqual([]);
    });
  });
});
