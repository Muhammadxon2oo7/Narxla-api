import { beforeEach, describe, expect, it } from "vitest";
import { Collector, seek } from "@/collect/run";
import { modelled, seekHope, seekNear, seekQueries, unlike } from "@/collect/seek";
import { SHOPS } from "@/collect/shops";
import { haulOf, health, openMarket, queueOf, seekOf, takeHaul, type MarketDb } from "@/collect/store";
import { openDb } from "@/db";
import { ownerRepo, userByTelegram } from "@/db/repo";
import { kindName } from "@/names/kinds";
import { kinReader, worthReader } from "@/server/kin";
import { trade } from "@/server/offers";
import { advices } from "@/server/watch";
import { importTable } from "@/sync/table";

const now = new Date("2026-12-19T06:00:00Z");
const row = (title: string, price: number) => ({ title, variant: null, code: null, price, cost: null, stock: null, sold: null, commission: null, delivery: null });

describe("tovar turi nomidan", () => {
  it("o'zbekcha nomdan ruscha tur chiqadi, ruschasi o'zicha qoladi", () => {
    expect([kindName("Ayollar sharfi"), kindName("Samsung Galaxy A16"), kindName("Elektr choynak 2 litr"), kindName("Xiaomi Electric Kettle 2")]).toEqual(["шарф женский", "смартфон samsung", "электрочайник электрический", "чайник xiaomi"]);
    expect(kindName("Чайник электрический")).toContain("айник");
    expect(kindName("ABC-123")).toBeNull();
  });
  it("boshqa tur, aksessuar va boshqa odamga mo'ljallangani o'xshash emas", () => {
    const near = (title: string, other: string) => seekNear(title, kindName(title)!, { title: other, category: null });
    expect(near("Ayollar sharfi", "Шарф женский тёплый")).toBeGreaterThan(50);
    expect(near("Ayollar sharfi", "Шарф мужской")).toBe(0);
    expect(near("Elektr choynak", "Крышка для чайника")).toBe(0);
    expect(near("Samsung Galaxy A16", "Чехол для Samsung Galaxy A16")).toBe(0);
  });
  it("har do'konning yozuvi topiladi", () => {
    const q = seekQueries("Elektr choynak", kindName("Elektr choynak")!).at(-1)!;
    expect(q).toContain('"chaynik"*');
    expect(seekHope("Elektr choynak", kindName("Elektr choynak")!, "elektricheskiy chaynik xiaomi")).toBeGreaterThan(0);
    expect(seekHope("Elektr choynak", kindName("Elektr choynak")!, "podstavka dlya chaynika")).toBe(0);
  });
});

describe("do'koni ulanmagan odamning tovari", () => {
  let db: MarketDb;
  beforeEach(() => { db = openMarket(":memory:"); });
  const shop = { ...SHOPS.find((s) => s.id === "mediapark")!, gap: 0 };
  const goods = [["elektricheskiy-chaynik-artel-1", "Чайник электрический Artel 1.8 л", 210_000], ["chaynik-elektricheskiy-tefal-2", "Чайник электрический Tefal", 390_000], ["elektrochaynik-bosch-3", "Электрочайник Bosch", 420_000], ["chaynik-elektricheskiy-gorenje-4", "Чайник Gorenje", 310_000], ["utyug-philips-5", "Утюг Philips", 500_000], ["filtr-dlya-chaynika-6", "Фильтр для чайника", 250_000]] as const;
  const urlOf = (slug: string) => { const u = `https://mediapark.uz/products/view/${slug}`; expect(shop.goods.test(u), u).toBe(true); return u; };
  const calls: string[] = [];
  const list = () => {
    db.prepare("INSERT INTO sources (id, listed_at) VALUES ('mediapark', ?) ON CONFLICT (id) DO UPDATE SET listed_at = excluded.listed_at").run(now.toISOString());
    for (const [slug] of goods) db.prepare("INSERT INTO pages (source, url, words, listed_at) VALUES ('mediapark', ?, ?, ?)").run(urlOf(slug), slug.replaceAll("-", " "), now.toISOString());
  };
  const transport = async (u: string) => {
    calls.push(u);
    if (u.endsWith("robots.txt")) return new Response("", { status: 404 });
    const g = goods.find(([slug]) => u.endsWith(slug))!;
    return new Response(`<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: g[1], image: "https://cdn.mediapark.uz/rasm.webp", offers: { "@type": "Offer", price: g[2], priceCurrency: "UZS", availability: "InStock" } })}</script>${g[2]}`);
  };
  const collector = (until?: number) => new Collector({ db, shop, agent: "x", transport, wait: async () => {}, now: () => now, ...(until !== undefined && { until }) });

  it("faqat nomi yozilgan tovar uchun o'xshashlari rasmi va narxi bilan topiladi, narxi ham shundan chiqadi", async () => {
    calls.length = 0;
    const app = openDb(":memory:");
    const user = userByTelegram(app, 7);
    const repo = ownerRepo(app, user.id, () => now.toISOString());
    const shopId = repo.addTableShop({ marketplace: "other", name: "Do'kon", commission: 1_000, delivery: 9_000 });
    importTable(app, user.id, shopId, [row("Elektr choynak 2 litr", 600_000)], { now });

    // Server nomni beradi, kompyuter qidiradi, topilgani serverga qaytadi.
    const server = openMarket(":memory:");
    trade(app, server, now);
    expect(queueOf(server).seeks).toEqual([{ title: "Elektr choynak 2 litr", kind: "электрочайник электрический", own: null, wide: 0 }]);
    const read = () => { const products = repo.products(); const kin = kinReader(products, now, () => server); return { p: products[0]!, kin, v: kin(products[0]!)! }; };
    expect(read().v).toMatchObject({ list: [], looked: false, by: "name", progress: { looked: 0 } });

    list();
    seek(db, queueOf(server).seeks!, now);
    expect(await collector().quick()).toEqual({ had: 1, left: 0 });
    expect(calls.some((u) => u.includes("utyug") || u.includes("filtr"))).toBe(false);
    takeHaul(server, JSON.parse(JSON.stringify(haulOf(db, ["mediapark"], "2026-12-19T00:00:00Z"))));

    const { p, kin, v } = read();
    expect(v.list.map((o) => o.price).sort()).toEqual([210_000, 310_000, 390_000, 420_000]);
    expect(v.list.every((o) => o.source === "mediapark" && o.image === "https://cdn.mediapark.uz/rasm.webp")).toBe(true);
    expect(v.progress!.looked).toBe(1);
    const w = worthReader([p], kin)(p)!;
    expect(w.mid).toBeGreaterThan(300_000);
    expect(w.mid).toBeLessThan(400_000);
    expect(advices(repo, user, [p], now, kin).get(p.id)!.advice).toMatchObject({ kind: "fair", price: 510_000, fit: w.price, limited: true });
  });
  it("kompyuterdan ham ochilmagan do'kon serverda to'xtagan deb turadi, narx kelishi bilan tiklanadi", () => {
    const server = openMarket(":memory:");
    db.prepare("INSERT INTO sources (id, failed, stop) VALUES ('mediapark', 4, 'down')").run();
    takeHaul(server, haulOf(db, ["mediapark"], "2026-12-19T00:00:00Z"));
    expect(health(server)).toMatchObject([{ id: "mediapark", read_at: null, stop: "down", stopped_at: expect.any(String) }]);
    db.prepare("UPDATE sources SET read_at = '2026-12-20T05:00:00.000Z', stop = NULL, failed = 0").run();
    takeHaul(server, haulOf(db, ["mediapark"], "2026-12-19T00:00:00Z"));
    expect(health(server)).toMatchObject([{ read_at: "2026-12-20T05:00:00.000Z", stop: null, stopped_at: null }]);
  });
  it("vaqti tugasa to'xtaydi va qolgani borligini aytadi, qayta so'ralgani yo'q", async () => {
    list();
    seek(db, [{ title: "Elektr choynak", kind: "электрочайник", own: null }], now);
    expect(await collector(now.getTime()).quick()).toEqual({ had: 1, left: 1 });
    expect(await collector().quick()).toEqual({ had: 1, left: 0 });
    expect(seekOf(db, "Elektr choynak")!.list).toHaveLength(4);
  });
  it("sotuvdan olingan sahifalar do'konni to'xtatmaydi, ertaga qayta ochilmaydi", async () => {
    list();
    const old = Array.from({ length: 7 }, (_, i) => urlOf(`elektrochaynik-eski-${i + 10}`));
    for (const u of old) db.prepare("INSERT INTO pages (source, url, words, listed_at) VALUES ('mediapark', ?, 'elektricheskiy chaynik eski', ?)").run(u, now.toISOString());
    let opened: string[] = [];
    const bare = async (u: string) => { opened.push(u); return old.includes(u) ? new Response(`<script type="application/ld+json">{"@type":"Product","name":"Электрочайник"}</script>`) : transport(u); };
    const go = (at: Date) => new Collector({ db, shop, agent: "x", transport: bare, wait: async () => {}, now: () => at });
    seek(db, [{ title: "Elektr choynak", kind: "электрочайник", own: null }], now);
    expect(await go(now).quick()).toEqual({ had: 1, left: 0 });
    expect(opened.filter((u) => old.includes(u)).length).toBeGreaterThanOrEqual(5);
    expect(db.prepare("SELECT stopped_at, stop FROM sources WHERE id = 'mediapark'").get()).toEqual({ stopped_at: null, stop: null });
    expect(seekOf(db, "Elektr choynak")!.list).toHaveLength(4);
    const before = opened.filter((u) => old.includes(u));
    opened = [];
    await go(new Date(now.getTime() + 24 * 3_600_000)).seek();
    expect(opened.filter((u) => before.includes(u))).toEqual([]);
  });
  it("ommabop tovar sotuvchilarnikidan keyin to'ldiriladi va hech kimni kutib turgan deb ko'rsatmaydi", async () => {
    list();
    const from = calls.length;
    seek(db, [{ title: "электрочайник", kind: "электрочайник", own: null, wide: 1 }, { title: "Elektr choynak", kind: "электрочайник", own: null }], now);
    expect(queueOf(db).seeks!.map((s) => s.wide)).toEqual([0, 1]);
    expect(await collector().quick()).toEqual({ had: 1, left: 0 });
    expect(seekOf(db, "электрочайник")!.list).toHaveLength(4);
    // Bitta sahifa ikki nom uchun ikki marta ochilmaydi.
    const opened = calls.slice(from).filter((u) => !u.endsWith("robots.txt"));
    expect(new Set(opened).size).toBe(opened.length);
  });
  it("narxi bor sahifalarning taklifi birdan yo'qolsa, sayt shakli o'zgargan deb to'xtaydi", async () => {
    const slugs = Array.from({ length: 6 }, (_, i) => urlOf(`elektrochaynik-x-${i + 20}`));
    list();
    let full = true;
    const site = async (u: string) => u.endsWith("robots.txt") ? new Response("", { status: 404 }) : new Response(`<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Электрочайник", ...(full && { offers: { "@type": "Offer", price: 300_000, priceCurrency: "UZS" } }) })}</script>`);
    const c = () => new Collector({ db, shop, agent: "x", transport: site, wait: async () => {}, now: () => now });
    for (const u of slugs) await c().page(u);
    full = false;
    const after = c();
    await expect((async () => { for (const u of slugs) await after.page(u); })()).rejects.toThrow("takliflar");
  });
  it("qo'lda yozilgan tovar o'zi ichki raqami bilan birovning Uzum sahifasiga ulanib qolmaydi", () => {
    const app = openDb(":memory:");
    const user = userByTelegram(app, 8);
    const repo = ownerRepo(app, user.id, () => now.toISOString());
    const shopId = repo.addTableShop({ marketplace: "uzum", name: "Do'kon", commission: null, delivery: null });
    const [id] = importTable(app, user.id, shopId, [row("Ayollar sharfi", 60_000)], { now });
    trade(app, db, now);
    const demo = (n: number) => !queueOf(db).owns!.includes(n);
    expect([demo(repo.product(id!)!.external_product), queueOf(db).seeks![0]!.own]).toEqual([true, null]);
    repo.describeProduct(id!, { page: 777_001 });
    trade(app, db, now);
    expect([queueOf(db).owns!.includes(777_001), queueOf(db).seeks![0]!.own]).toEqual([true, 777_001]);
  });
});

describe("boshqa tovar o'xshash deb olinmaydi", () => {
  const no: [string, string][] = [
    ["Makiyaj cho'tkalari to'plami, yuz va ko'z uchun kosmetik chotkalar, 13 dona", "Щетка металлическая TOTAL 50 мм TAC34021"],
    ["Kiprik uzunlashtirish uchun gidrogel patchilar 5 va 10 juft", "Патч-корд - 3.0mm FC/UPC-FC/UPC SM Simplex 3m"],
    ["Kiprik uzunlashtirish uchun gidrogel patchilar 5 va 10 juft", "Патчи для пяток WONDER SOFT HEEL MOISTURE PATCH"],
    ["Orqa bel uchun silikon massaj gilamchasi", "G7 sichqoncha gilamchasi"],
    ["Ayollar, klassik sumka, yelka orqali", "Сумка для инструмента Matrix , 14 карманов"],
    ["Ayollar, klassik sumka, yelka orqali", "Сумка для ноутбука Slim-15,6"],
    ["Ayollar, klassik sumka, yelka orqali", "YESIDO WB32 kulrang sumkasi"],
    ["Wiwu City Commuter Bag 13.3\" kulrang noutbuk sumkasi", "TACTIX 323510P asboblar sumkasi"],
    ["Yengil sport krossovkalari, maktab uchun, o'lchamlari 26-36", "Кроссовки мужские, спортивная обувь SKross24 40"],
    ["Qizlar uchun tuflilar, o'lchami 26-36, sovg'a", "Туфли женские"],
    ["Sovg'a to'plami 8 ta 1 da: qo'l kremi + himoya lab balzami", "Крем для лица Bergamo Magic Snail BB, 50 мл"],
    ["Uniseks bosma naqshli paxta paypoqlar, komplektda 10, 5, 3 juft", "Футболки с принтом из хлопчатобумажной ткани"],
    ["Kofe filtri, har bir paketga 100 dona, 2-4 stakan uchun", "Многоразовый кофейный фильтр из нержавеющей стали 304"],
  ];
  const yes: [string, string][] = [
    ["Makiyaj cho'tkalari to'plami, yuz va ko'z uchun kosmetik chotkalar, 13 dona", "Набор косметических кистей для макияжа"],
    ["Ayollar, klassik sumka, yelka orqali", "Сумка женская SUMKA 067"],
    ["Wiwu City Commuter Bag 13.3\" kulrang noutbuk sumkasi", "Сумка для ноутбука 2E, Beginner 16”, серая"],
    ["Bolalar uchun issiq toqilgan shapka", "Шапка бини вязаная, детская"],
    ["Sovg'a to'plami 8 ta 1 da: qo'l kremi + himoya lab balzami", "Qo'l kremi WONDER Moisturising Hand Lotion"],
    ["Ayollar uchun kapron kolgotkalar, oq va qora rangda", "Колготки Banas Сolour WalhalaKol5"],
  ];
  it.each(no)("%s, %s", (own, title) => expect(unlike(own, { title, category: null }, true)).toBe(true));
  it.each(yes)("o'xshash: %s, %s", (own, title) => expect(unlike(own, { title, category: null }, true)).toBe(false));
  it("modeli narxini hal qiladigan tovar taniladi", () => {
    expect(["Haier ES15V-SQM2 suv isitgichi", "Novey C10 kulrang telefoni", "iPhone", "Xiaomi Smart Band 10", "Xiaomi Redmi Buds 6 Play Black simsiz quloqchini"].map(modelled)).toEqual([true, true, true, true, true]);
    expect(["Ayollar, klassik sumka", "Samsung uchun telefon gilofi", "Elektr choynak 2 litr"].map(modelled)).toEqual([false, false, false]);
  });
});
