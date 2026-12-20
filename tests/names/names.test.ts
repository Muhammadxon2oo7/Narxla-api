import { beforeEach, describe, expect, it } from "vitest";
import { Collector, want } from "@/collect/run";
import { SHOPS } from "@/collect/shops";
import { openMarket, saveOffer } from "@/collect/store";
import { openDb, type Db } from "@/db";
import { ownerRepo, userByTelegram } from "@/db/repo";
import { aliasOf, nameGoods, plainName, resume, standard } from "@/names";
import { BATCH, type Reading } from "@/names/groq";
import { offersOf, titlesOf, trade } from "@/server/offers";
import { importTable } from "@/sync/table";

const r = (brand: string, model: string, spec = "", clear = true, kind = ""): Reading => ({ i: 0, brand, model, spec, clear, kind });
const now = new Date("2026-12-19T06:00:00Z");

describe("nomni tekshirish", () => {
  it("turli yozuv aniq nomga keladi", () => {
    expect(standard("ayfon 15 pro 256", r("Apple", "iPhone 15 Pro", "256GB"))).toBe("Apple iPhone 15 Pro 256GB");
    expect(standard("самсунг а16 8/256", r("Samsung", "Galaxy A16", "8/256GB"))).toBe("Samsung Galaxy A16 8/256GB");
    expect(standard("редми нот 14", r("Xiaomi", "Xiaomi Redmi Note 14"))).toBe("Xiaomi Redmi Note 14");
  });
  it("odam yozmagan raqam, boshqa brend, noma'lum brend va begona matn qabul qilinmaydi", () => {
    expect(standard("ayfon pro", r("Apple", "iPhone 15 Pro", "256GB"))).toBeNull();
    expect(standard("redmi note 14", r("Xiaomi", "Redmi Note 14", "256GB"))).toBeNull();
    expect(standard("samsung a16", r("Xiaomi", "Redmi A16"))).toBeNull();
    expect(standard("ko'ylak", r("Zara", "Dress"))).toBeNull();
    expect(standard("ayfon 15", r("Apple", "iPhone 15 <b>1 so'm</b>"))).toBeNull();
    expect(standard("ayfon 15", r("Apple", "iPhone 15", "", false))).toBeNull();
    expect(standard("ayfon 15", undefined)).toBeNull();
  });
  it("tushunarli nom xizmatga yuborilmaydi", () => {
    expect([plainName("Xiaomi Electric Kettle 2"), plainName("Samsung Galaxy A16 8/256"), plainName("ayfon 15 pro"), plainName("ayollar ko'ylagi")]).toEqual([true, true, false, false]);
  });
});

describe("nomlarni aniqlash", () => {
  let db: Db;
  beforeEach(() => { db = openDb(":memory:"); resume(); });
  const server = (items: Reading[], status = 200) => {
    const sent: { url: string; init: RequestInit }[] = [];
    return { sent, transport: async (url: string, init: RequestInit) => { sent.push({ url, init }); return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ items }) } }] }), { status, headers: { "retry-after": "120" } }); } };
  };
  it("to'plam bitta so'rovda ketadi, har nom bir marta so'raladi, faqat nom yuboriladi", async () => {
    const s = server([{ ...r("Apple", "iPhone 15 Pro", "256GB"), i: 0 }, { ...r("", "", "", false), i: 1 }]);
    const list = ["ayfon 15 pro 256", "ayollar ko'ylagi", "Xiaomi Electric Kettle 2"];
    expect(await nameGoods(db, list, { key: "sinov-kalit", now, transport: s.transport })).toBe(1);
    expect(await nameGoods(db, list, { key: "sinov-kalit", now, transport: s.transport })).toBe(0);
    expect(s.sent).toHaveLength(1);
    const body = JSON.parse(String(s.sent[0]!.init.body));
    expect(body.messages[1].content).toBe("0. ayfon 15 pro 256\n1. ayollar ko'ylagi");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect([aliasOf(db, list[0]!), aliasOf(db, list[1]!)]).toEqual(["Apple iPhone 15 Pro 256GB", null]);
  });
  it("kalit bo'lmasa so'rov ketmaydi, band bo'lsa kutadi, xato javob hech narsani buzmaydi", async () => {
    const s = server([], 429);
    expect(await nameGoods(db, ["ayfon 15"], { key: "", now, transport: s.transport })).toBe(0);
    expect(s.sent).toHaveLength(0);
    await nameGoods(db, ["ayfon 15"], { key: "k", now, transport: s.transport });
    await nameGoods(db, ["ayfon 15"], { key: "k", now: new Date(now.getTime() + 60_000), transport: s.transport });
    expect(s.sent).toHaveLength(1);
    await nameGoods(db, ["ayfon 15"], { key: "k", now: new Date(now.getTime() + 130_000), transport: async () => new Response("buzuq") });
    expect(aliasOf(db, "ayfon 15")).toBeNull();
  });
  it("kunlik chegaradan oshmaydi, bitta so'rovda chegaralangan nom", async () => {
    const s = server([]);
    for (let d = 0; d < 100; d++) await nameGoods(db, Array.from({ length: 20 }, (_, i) => `nomsiz ${"a".repeat(d % 50)} ${String.fromCharCode(97 + i)}${d > 49 ? "z" : ""}`), { key: "k", now, transport: s.transport });
    expect(s.sent.length).toBeLessThanOrEqual(90);
    expect(String(JSON.parse(String(s.sent[0]!.init.body)).messages[1].content).split("\n")).toHaveLength(BATCH);
  });
  it("aniqlangan nom bilan topilgan narx tovarga yetib boradi", async () => {
    const market = openMarket(":memory:");
    const repo = ownerRepo(db, userByTelegram(db, 5).id, () => now.toISOString());
    const shop = repo.addTableShop({ marketplace: "other", name: "Do'kon", commission: 1_000, delivery: 9_000 });
    importTable(db, userByTelegram(db, 5).id, shop, [{ title: "ayfon 15 pro 256", variant: null, code: null, price: 14_000_000, cost: null, stock: null, sold: null, commission: null, delivery: null }], { now });
    await nameGoods(db, titlesOf(db), { key: "k", now, transport: server([r("Apple", "iPhone 15 Pro", "256GB")]).transport });
    trade(db, market, now);
    const names = (market.prepare("SELECT title FROM wants ORDER BY title").all() as { title: string }[]).map((x) => x.title);
    expect(names).toEqual(["Apple iPhone 15 Pro 256GB", "ayfon 15 pro 256"]);
    const offer = saveOffer(market, "alifshop", "https://alifshop.uz/ru/moderated-offer/iphone-15-pro-256", { title: "Смартфон Apple iPhone 15 Pro 256GB", brand: "Apple", code: null, category: null, price: 13_500_000, old: null, inStock: true, method: "jsonld" }, now, { tag: null, changed: null });
    market.prepare("INSERT INTO matches (want, offer, score) SELECT id, ?, 95 FROM wants WHERE title LIKE 'Apple%'").run(offer);
    const p = repo.products()[0]!;
    expect(offersOf(p, [], () => market).list).toEqual([]);
    expect(offersOf(p, [], () => market, aliasOf(db, p.title))).toMatchObject({ alias: "Apple iPhone 15 Pro 256GB", list: [{ price: 13_500_000, same: true }] });
  });
});

describe("yangi tovar navbat kutmaydi", () => {
  it("faqat yangi nomlar qidiriladi, ro'yxati yo'q yoki to'xtagan do'kon so'ralmaydi", async () => {
    const market = openMarket(":memory:");
    const shop = { ...SHOPS.find((s) => s.id === "radius")!, gap: 0 };
    const url = "https://radius.uz/ru/product/1-jbl-go-4";
    const calls: string[] = [];
    const transport = async (u: string) => { calls.push(u); return u.endsWith("robots.txt") ? new Response("", { status: 404 }) : new Response(`<script type="application/ld+json">{"@type":"Product","name":"JBL Go 4","offers":{"@type":"Offer","price":600000,"priceCurrency":"UZS","availability":"InStock"}}</script>600 000`); };
    const go = () => new Collector({ db: market, shop, agent: "x", transport, wait: async () => {}, now: () => now }).quick();
    want(market, ["JBL Go 4 kolonka"], now);
    expect(await go()).toEqual({ had: 0, left: 0 });
    expect(calls).toEqual([]);
    market.prepare("UPDATE sources SET listed_at = ?").run(now.toISOString());
    market.prepare("INSERT INTO pages (source, url, words, listed_at) VALUES ('radius', ?, 'jbl go 4', ?)").run(url, now.toISOString());
    expect(await go()).toEqual({ had: 1, left: 0 });
    expect(calls).toContain(url);
    const n = calls.length;
    expect((await go()).had).toBe(0);
    expect(calls).toHaveLength(n);
    want(market, ["JBL Flip 7"], now);
    market.prepare("UPDATE sources SET stopped_at = ?").run(now.toISOString());
    expect((await go()).had).toBe(0);
  });
});
