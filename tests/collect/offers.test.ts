import { DEMO_URLS } from "@/demo/urls";
import { describe, expect, it } from "vitest";
import gold from "../gold/juftlar.json";
import { SHOPS } from "@/collect/shops";
import { openMarket, saveOffer } from "@/collect/store";
import { likeness, SAME } from "@/core/same";
import { openDb } from "@/db";
import { ownerRepo, userByTelegram } from "@/db/repo";
import { daysApart, monthsAgo, monthStarts, RATES, SPANS, rateOn, readRates, refreshRates, storedRates } from "@/market/cbu";
import { offersOf, pricesOf, searchTitle, trade } from "@/server/offers";
import { enabled, SOURCES } from "@/sources/registry";
import { importTable } from "@/sync/table";

describe("huquqiy reestr", () => {
  it("yig'uvchi biladigan har do'kon reestrda bor, yashili va egasi ruxsat bergani yoqilgan", () => {
    for (const s of SHOPS) expect(SOURCES.find((x) => x.id === s.id)?.group, s.id).toBe("shops");
    expect(SHOPS.filter((s) => enabled(s.id, {})).map((s) => s.id).sort()).toEqual(["alifshop", "asaxiy", "brandstore", "creditasia", "gopharm", "maxcom", "mediapark", "olcha", "openshop", "radius", "uzum"]);
    // Egasi qarori faqat sariq manbada bo'ladi: yashilga keraksiz, qizilni yoqib bo'lmaydi.
    expect(SOURCES.filter((s) => s.approved).map((s) => [s.id, s.light])).toEqual(["uzum", "radius", "gopharm", "creditasia", "maxcom"].map((id) => [id, "yellow"]));
  });
  it("sariq manba faqat egasi yozsa yoqiladi, qizili hech qachon, har biri o'chiriladi", () => {
    const all = SOURCES.map((s) => s.id).join(",");
    for (const s of SOURCES.filter((x) => x.light === "yellow" && !x.approved)) expect(enabled(s.id, {}), s.id).toBe(false);
    expect(enabled("uzum", { SOURCES_OFF: "uzum" })).toBe(false);
    for (const s of SOURCES.filter((x) => x.light === "red")) expect(enabled(s.id, { SOURCES_ON: all }), s.id).toBe(false);
    expect(enabled("asaxiy", { SOURCES_OFF: " asaxiy , olcha" })).toBe(false);
    expect(enabled("yoq", { SOURCES_ON: "yoq" })).toBe(false);
  });
  it("taqiqlangan saytlar uchun yig'uvchida kod yo'q, Uzumda faqat ro'yxat va tovar sahifasi ochiladi", () => {
    const hosts = SHOPS.flatMap((s) => s.hosts).join(" ");
    expect(hosts).not.toMatch(/olx|wildberries|glotr|texnopark|yandex|graphql|api-seller/);
    const u = SHOPS.find((s) => s.id === "uzum")!;
    const open = (x: string) => u.goods.test(x) || u.maps.test(x);
    expect(["https://uzum.uz/ru/product/termos-12", "https://uzum.uz/ru/product/termos-12?skuId=3", "https://uzum.uz/ru/sitemaps/products_7.xml"].every(open)).toBe(true);
    expect(["https://uzum.uz/ru/search?query=a", "https://uzum.uz/api/product/12", "https://uzum.uz/ru/cart", "https://graphql.uzum.uz/"].some(open)).toBe(false);
  });
});

describe("oltin to'plam", () => {
  const pairs = gold as [string, string, string, number, number][];
  it("kamida 200 juft, ikkala turi ham bor", () => {
    expect(pairs.length).toBeGreaterThanOrEqual(200);
    expect(pairs.filter((p) => p[4] === 1).length).toBeGreaterThan(80);
  });
  it("4G va 5G alohida sotiladigan telefonda farq sezildi, faqat 5G chiqqan modelda emas", () => {
    expect(likeness("Samsung Galaxy A16 6/128GB", "Samsung Galaxy A16 5G 6/128GB")).toBeLessThan(SAME);
    expect(likeness("Xiaomi Redmi Note 14 8/256GB", "Xiaomi Redmi Note 14 5G 8/256GB")).toBeLessThan(SAME);
    expect(likeness("Samsung A16 6/128GB", "Samsung Galaxy A16 5G 6/128GB")).toBeLessThan(SAME);
    expect(likeness("Honor X7c 8/256GB", "Honor X7c 5G 8/256GB")).toBeLessThan(SAME);
    expect(likeness("Samsung Galaxy S25 Ultra 12/256GB", "Samsung Galaxy S25 Ultra 5G 12/256GB")).toBeGreaterThanOrEqual(SAME);
  });
  it("aynan shu degani deyarli doim to'g'ri, ko'pi topiladi", () => {
    const said = pairs.filter(([a, b]) => likeness(a, b) >= SAME);
    const right = said.filter((p) => p[4] === 1).length;
    expect(right / said.length).toBeGreaterThanOrEqual(0.98);
    expect(right / pairs.filter((p) => p[4] === 1).length).toBeGreaterThanOrEqual(0.95);
  });
});

describe("topilgan narx tovarga yetib boradi", () => {
  const at = new Date("2026-12-19T06:00:00Z");
  const URL = "https://asaxiy.uz/product/jbl-go-4-qora";
  const offer = (price: number) => ({ title: "JBL Go 4 Black kolonka", brand: "JBL", code: null, category: null, price, old: null, inStock: true, method: "jsonld+text" as const });
  const setup = () => {
    const db = openDb(":memory:"), market = openMarket(":memory:");
    const user = userByTelegram(db, 77, "uz");
    const repo = ownerRepo(db, user.id);
    const shop = repo.addTableShop({ marketplace: "other", name: "Do'kon", commission: 1_000, delivery: 5_000 });
    const [id] = importTable(db, user.id, shop, [{ title: "JBL Go 4 kolonka", variant: null, code: null, price: 700_000, cost: 400_000, stock: null, sold: null, commission: 1_000, delivery: 5_000 }]);
    return { db, market, user, repo, id: id! };
  };
  it("bozor bazasiga faqat tovar nomi o'tadi, egasi haqida hech narsa", () => {
    const { db, market } = setup();
    trade(db, market, at);
    expect(market.prepare("SELECT title FROM wants").all()).toEqual([{ title: "JBL Go 4 kolonka" }]);
    expect((market.prepare("SELECT group_concat(sql) s FROM sqlite_master").get() as { s: string }).s).not.toMatch(/\b(?:user|users|user_id|telegram|telegram_id|token|owner|key_cipher)\b/i);
  });
  it("topilgan narx manzili va vaqti bilan chiqadi, juda uzog'i belgilanadi", () => {
    const { db, market, repo, id } = setup();
    trade(db, market, at);
    const p = repo.product(id)!;
    expect(offersOf(p, [], () => market)).toMatchObject({ list: [], looked: 0 });
    const a = saveOffer(market, "asaxiy", URL, offer(639_000), at, { tag: null, changed: null });
    const b = saveOffer(market, "olcha", "https://olcha.uz/ru/product/view/jbl-go-4", offer(18_756), at, { tag: null, changed: null });
    for (const o of [a, b]) market.prepare("INSERT INTO matches (want, offer, score) SELECT id, ?, 94 FROM wants WHERE title = ?").run(o, searchTitle(p));
    const { list } = offersOf(p, [{ url: URL }], () => market);
    expect(list.map((o) => [o.shop, o.price, o.odd, o.watched, o.same, o.seen_at])).toEqual([["Olcha", 18_756, true, false, true, at.toISOString()], ["Asaxiy", 639_000, false, true, true, at.toISOString()]]);
  });
  it("namuna uchun narx va kunlik tarix bazadan olinadi, yo'q sahifa o'ylab topilmaydi", () => {
    const { market } = setup();
    saveOffer(market, "asaxiy", URL, offer(720_000), at, { tag: null, changed: null });
    const later = new Date(at.getTime() + 24 * 3_600_000);
    saveOffer(market, "asaxiy", URL, offer(639_000), later, { tag: null, changed: null });
    const got = pricesOf([URL, "https://asaxiy.uz/product/yoq"], () => market);
    expect(Object.keys(got)).toEqual([URL]);
    expect(got[URL]).toMatchObject({ price: 639_000, prev: 720_000, in_stock: true, seen_at: later.toISOString() });
    expect(got[URL]!.days.map((d) => [d.day, d.last])).toEqual([["2026-12-19", 720_000], ["2026-12-20", 639_000]]);
    expect(pricesOf([URL], () => { throw new Error("yo'q"); })).toEqual({});
  });
  it("bozor bazasi ochilmasa, tovar sahifasi yiqilmaydi", () => {
    const { repo, id } = setup();
    expect(offersOf(repo.product(id)!, [], () => { throw new Error("yo'q"); })).toMatchObject({ list: [], looked: 0 });
  });
  it("kuzatuvdagi do'kon narxi tushsa, raqobatchi yangilanadi va xabar chiqadi; eski o'qish ustidan yozilmaydi", () => {
    const { db, market, repo, id, user } = setup();
    const old = ownerRepo(db, user.id, () => at.toISOString());
    old.addRival(id, { external_product: null, external_sku: null, url: URL, title: "JBL Go 4", seller: "Asaxiy", price: 720_000, in_stock: true, source: "market" });
    saveOffer(market, "asaxiy", URL, offer(720_000), new Date(at.getTime() - 1_000), { tag: null, changed: null });
    expect(trade(db, market, at)).toBe(0);
    const later = new Date(at.getTime() + 24 * 3_600_000);
    saveOffer(market, "asaxiy", URL, offer(639_000), later, { tag: null, changed: null });
    expect(trade(db, market, later)).toBe(1);
    expect(repo.rivals(id)[0]).toMatchObject({ price: 639_000, prev: 720_000, source: "market", seen_at: later.toISOString() });
    expect(repo.alerts().map((a) => a.kind)).toEqual(["rival"]);
    expect(trade(db, market, later)).toBe(0);
    expect((market.prepare("SELECT url FROM links").all() as { url: string }[]).map((l) => l.url).sort()).toEqual([URL, ...DEMO_URLS.map((u) => (u.startsWith("https://uzum.uz/") ? u.split("?")[0]! : u))].sort());
  });
});

describe("Markaziy bank kursi", () => {
  const body = (over: object = {}) => ["USD", "CNY", "RUB", "TRY", "EUR", "GBP", "JPY", "KZT", "KGS", "TJS"].map((Ccy, i) => ({ id: i, Ccy, Nominal: Ccy === "USD" ? "10" : "1", Rate: "121186.70", Date: "18.12.2026", ...over }));
  const reply = (b: unknown, status = 200) => async (url: string, init: RequestInit) => { asked.push(`${init.method} ${url}`); return new Response(JSON.stringify(b), { status }); };
  let asked: string[] = [];
  it("kun javobdan olinadi, nominalga bo'linadi", async () => {
    asked = [];
    const r = await readRates("2026-12-20", reply(body()));
    expect(r).toMatchObject({ day: "2026-12-18", rates: { USD: 12_118.67, CNY: 121_186.7 } });
    expect(asked).toEqual(["GET https://cbu.uz/uz/arkhiv-kursov-valyut/json/all/2026-12-20/"]);
  });
  it("shakli buzuq yoki kursi yo'q javob qabul qilinmaydi", async () => {
    await expect(readRates("2026-12-20", reply(body({ Rate: "abc" })))).rejects.toThrow();
    await expect(readRates("2026-12-20", reply(body().slice(1)))).rejects.toThrow();
    await expect(readRates("2026-12-20", reply({}, 503))).rejects.toThrow(/503/);
    await expect(readRates("../x", reply(body()))).rejects.toThrow(/kun/);
  });
  it("kuniga bitta so'rov, yiqilsa dastur bilan kelgan kurs o'z sanasi bilan qoladi", async () => {
    const db = openDb(":memory:");
    asked = [];
    const now = new Date("2026-12-21T06:00:00Z");
    expect(await refreshRates(db, now, reply({}, 500))).toBe(false);
    expect(await refreshRates(db, now, reply(body()))).toBe(false);
    expect(asked).toHaveLength(1);
    expect(storedRates(db)).toEqual(RATES);
    expect(await refreshRates(db, new Date("2026-12-22T06:00:00Z"), reply(body({ Date: "22.12.2026" })))).toBe(true);
    expect(storedRates(db).at(-1)!.day).toBe("2026-12-22");
    expect(rateOn(RATES, "2020-01-01")).toBeNull();
    // Solishtiriladigan kunlar yaqin atrofda bor: "bir oyda" degani haqiqatan bir oy.
    for (const n of Object.values(SPANS)) { const want = monthsAgo(RATES.at(-1)!.day, n); expect(daysApart(rateOn(RATES, want)!.day, want)).toBeLessThanOrEqual(4); }
    expect(monthStarts("2026-12-19")).toEqual(expect.arrayContaining(["2025-12-01", "2026-12-01"]));
    expect(RATES.length).toBeGreaterThanOrEqual(13);
  });
});
