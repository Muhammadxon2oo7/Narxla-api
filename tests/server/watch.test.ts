import { beforeEach, describe, expect, it } from "vitest";
import { outgoing } from "@/bot/alerts";
import { openDb, type Db } from "@/db";
import { createLocalUser, ownerRepo, RIVALS_MAX, userByTelegram } from "@/db/repo";
import { testAlerts, testShop } from "../fixtures/shop";
import { statistics, statsFrom } from "@/server/stats";
import { readLink, recordRival } from "@/server/watch";
import { dueShops, raiseAlerts, syncShop } from "@/sync/shop";
import type { UzumReader } from "@/uzum/client";

const day = (s: string, h = 10) => new Date(`2026-12-${s}T${String(h - 5).padStart(2, "0")}:00:00Z`);
let price = 100_000;
let stock = 5;
let sold: (from: Date) => number = () => 0;
const reader = {
  shops: async () => [],
  products: async () => [{ productId: 1, title: "Termos", category: null, commission: null, skuList: [{ skuId: 11, skuTitle: null, skuFullTitle: null, characteristics: "ko'k", price, purchasePrice: 50_000, commission: 15, archived: false, quantityActive: stock, quantityFbs: 0 }] }],
  sales: async (_: number, from: Date, to: Date) => {
    const month = to.getTime() - from.getTime() > 2 * 86_400_000;
    const n = sold(from) * (month ? 30 : 1);
    return n ? [{ skuId: 11, amount: n, amountReturns: 0, sellPrice: price * n, commission: 15_000 * n, logisticDeliveryFee: 6_000 * n, purchasePrice: null }] : [];
  },
} as unknown as UzumReader;

let db: Db;
let alice: number;
const repo = (now = day("19")) => ownerRepo(db, alice, () => now.toISOString());
const sync = (now: Date) => syncShop(db, repo().shops()[0]!, { reader, now });
const other = { external_product: 777, external_sku: null, url: "https://uzum.uz/uz/product/x-777", title: "Begona", seller: "Do'kon B", in_stock: true, source: "page" } as const;

beforeEach(async () => {
  [price, stock, sold] = [100_000, 5, () => 0];
  db = openDb(":memory:");
  alice = userByTelegram(db, 5).id;
  repo().saveShop(10, "Do'kon", "shifr");
  await sync(day("19"));
});
const product = () => repo().products()[0]!;

describe("raqobatchi narxi", () => {
  it("qo'shiladi, tarixi va oldingi narxi saqlanadi, ikki marta qo'shilmaydi", () => {
    const id = repo(day("17")).addRival(product().id, { ...other, price: 98_000 })!;
    expect(repo(day("18")).addRival(product().id, { ...other, price: 96_000 })).toBe(id);
    expect(recordRival(db, alice, id, { price: 96_000, in_stock: true, source: "page" }, day("19"))).toBe(true);
    expect(repo().rivals()).toHaveLength(1);
    expect(repo().rival(id)).toMatchObject({ price: 96_000, prev: 98_000, changed_at: day("18").toISOString(), seen_at: day("19").toISOString() });
    expect(repo().rivalHistory(id).map((d) => d.last)).toEqual([98_000, 96_000, 96_000]);
  });
  it("xabar faqat egasi tanlagan foizdan ko'p tushganda chiqadi, narxning o'zi har doim yoziladi", () => {
    const id = repo(day("17")).addRival(product().id, { ...other, price: 98_000 })!;
    const before = repo().alerts().length;
    repo().updateSettings({ step: 500 });
    recordRival(db, alice, id, { price: 95_000, in_stock: true, source: "page" }, day("19"));
    expect([repo().alerts().length, repo().rival(id)!.price]).toEqual([before, 95_000]);
    recordRival(db, alice, id, { price: 90_000, in_stock: true, source: "page" }, day("19", 12));
    expect(repo().alerts().length).toBe(before + 1);
  });
  it("har kuni ozdan tushgan narx ham xabar beradi, xabardan keyin qaytadan sanaydi", () => {
    let now = 110_000;
    const id = repo(day("01")).addRival(product().id, { ...other, price: now })!;
    const before = repo().alerts().length;
    for (let d = 2; d <= 19; d++) recordRival(db, alice, id, { price: (now -= 900), in_stock: true, source: "page" }, day(String(d).padStart(2, "0")));
    const own = product().price;
    expect(now).toBeLessThan(own);
    expect(repo().alerts().length).toBeGreaterThan(before);
  });
  it("bir kunlik ortiqcha nol keyingi xabarga o'lchov bo'lmaydi, bir kunda ozdan tushishlar esa yig'iladi", () => {
    const id = repo(day("01")).addRival(product().id, { ...other, price: 100_500 })!;
    const see = (price: number, d: string, h = 10) => recordRival(db, alice, id, { price, in_stock: true, source: "page" }, day(d, h));
    see(1_000_000, "02"); see(100_500, "03");
    const before = repo().alerts().length;
    see(100_400, "18");
    expect(repo().alerts().length).toBe(before);
    for (const [k, price] of [100_000, 99_600, 99_200, 98_800].entries()) see(price, "19", 10 + k);
    expect(repo().alerts().length).toBeGreaterThan(before);
    expect(repo().alerts().every((a) => (a.was ?? 0) < 200_000)).toBe(true);
  });
  it("bir tovarga chegaradan ko'p qo'shilmaydi", () => {
    const ids = Array.from({ length: RIVALS_MAX + 2 }, (_, i) => repo().addRival(product().id, { ...other, external_product: 800 + i, price: 90_000 }));
    expect(ids.filter((x) => x === null)).toHaveLength(2);
  });
  it("arzonlashsa bitta xabar va tavsiya chiqadi, qo'lda yozilgan narx uchun chiqmaydi", () => {
    const id = repo(day("18")).addRival(product().id, { ...other, price: 99_000 })!;
    recordRival(db, alice, id, { price: 90_000, in_stock: true, source: "page" }, day("19"));
    recordRival(db, alice, id, { price: 90_000, in_stock: true, source: "page" }, day("19", 11));
    recordRival(db, alice, id, { price: 88_000, in_stock: true, source: "hand" }, day("19", 12));
    const list = repo().alerts();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: "rival", was: 99_000, rival: 90_000, price: 100_000, advice: 89_100 });
    const { reply } = outgoing(db, day("19", 13))[0]!;
    expect(reply.text).toContain("raqobatchi arzonlashtirdi");
    expect(reply.buttons![0]).toContainEqual({ text: "Tavsiya narxni nusxalash", copy: "89100" });
  });
  it("sizdan qimmat, bir foizdan kam tushgan, sotuvda yo'q yoki kuzatilmayotgan holatda xabar yo'q", () => {
    const run = (from: number, to: number, in_stock = true) => {
      const id = repo(day("18")).addRival(product().id, { ...other, external_product: from, price: from })!;
      recordRival(db, alice, id, { price: to, in_stock, source: "page" }, day("19"));
      repo().removeRival(id);
    };
    run(130_000, 110_000);
    run(99_000, 98_500);
    run(99_000, 80_000, false);
    repo().muteProduct(product().id, true);
    run(99_000, 90_000);
    expect(repo().alerts()).toEqual([]);
  });
  it("40 foiz tushsa tekshirishni so'raydi, tasdiqlansa tavsiya beradi", () => {
    const id = repo(day("18")).addRival(product().id, { ...other, price: 150_000 })!;
    recordRival(db, alice, id, { price: 88_000, in_stock: true, source: "service" }, day("19"));
    expect(repo().alerts()[0]!.kind).toBe("rival_sharp");
    expect(repo().trustRival(id)).toBe(true);
    expect(repo().rival(id)!.prev).toBeNull();
  });
  it("begona odam ko'rmaydi va o'zgartira olmaydi", () => {
    const id = repo().addRival(product().id, { ...other, price: 90_000 })!;
    const bob = createLocalUser(db);
    const b = ownerRepo(db, bob);
    expect([b.rivals(), b.rival(id), b.rivalHistory(id), b.changes(), b.sales("2000"), b.salesRead("2000")]).toEqual([[], undefined, [], [], [], []]);
    expect([b.removeRival(id), b.trustRival(id), b.setRule(product().id, "keep"), b.addRival(product().id, { ...other, price: 1 }), recordRival(db, bob, id, { price: 1, in_stock: true, source: "page" })]).toEqual([false, false, false, null, false]);
    expect(repo().rival(id)!.price).toBe(90_000);
  });
  it("do'kon uzilsa, hammasi birga o'chadi", async () => {
    repo().addRival(product().id, { ...other, price: 90_000 });
    price = 95_000;
    sold = () => 2;
    await sync(day("20"));
    for (const t of ["rivals", "rival_days", "price_changes", "sales_days", "sales_read"]) expect((db.prepare(`SELECT count(*) n FROM ${t}`).get() as { n: number }).n, t).toBeGreaterThan(0);
    repo().removeShop(repo().shops()[0]!.id);
    for (const t of ["rivals", "rival_days", "price_changes", "sales_days", "sales_read"]) expect(db.prepare(`SELECT count(*) n FROM ${t}`).get(), t).toEqual({ n: 0 });
  });
});

describe("o'z narxi va sotuvi", () => {
  it("narx o'zgarishi o'sha paytdagi tavsiya bilan yoziladi", async () => {
    repo().addRival(product().id, { ...other, price: 95_000 });
    price = 94_000;
    await sync(day("19", 12));
    await sync(day("19", 13));
    expect(repo().changes()).toMatchObject([{ was: 100_000, price: 94_000, advised: 94_000, day: "2026-12-19" }]);
  });
  it("sotuv kunma-kun yig'iladi: birinchi oy 10 kundan, keyin 5 kundan, o'qilgan kun qayta so'ralmaydi", async () => {
    sold = () => 3;
    await sync(day("19", 12));
    // Do'kon ulanganda o'n kun o'qilgan, bu ikkinchi safar.
    expect(repo().salesRead("2000")).toHaveLength(20);
    await sync(day("19", 13));
    expect(repo().salesRead("2000")).toHaveLength(30);
    await sync(day("19", 14));
    expect(repo().salesRead("2000")).toHaveLength(35);
    for (let h = 15; h < 24; h++) await sync(day("19", h));
    expect(repo().salesRead("2000")).toHaveLength(60);
    expect(repo().salesRead("2000").at(-1)!.day).toBe("2026-12-18");
    expect(repo().sales("2026-12-01")[0]).toMatchObject({ sold: 3, price: 100_000 });
  });
  it("7 kunlik foyda haqiqiy sotuvdan chiqadi; yig'ilmagan bo'lsa, raqam aytilmaydi", async () => {
    const stats = () => statistics({ user: repo().user()!, products: repo().products(), history: (id) => repo().history(id), changes: repo().changes(), sales: repo().sales(statsFrom(day("19"))), read: repo().salesRead(statsFrom(day("19"))) }, day("19"));
    db.prepare("DELETE FROM sales_read").run();
    expect(stats().week).toBeNull();
    sold = (d) => (d >= new Date("2026-12-11T19:00:00Z") ? 2 : 1);
    for (let h = 12; h < 16; h++) await sync(day("19", h));
    const s = stats();
    expect(s.week!.missed).toBe(0);
    expect(s.month!.items[0]!.kept).toBe(s.month!.left);
    expect(s.month!.parts.reduce((a, p) => a + p.sum, s.month!.left)).toBe(s.month!.revenue);
    expect(s.week!.sum).toBe(s.week!.before! * 2);
    expect(s.live).toBe(true);
  });
  it("har soatda o'qiladi, Uzum cheklasa 6 soat kutiladi", () => {
    const at = (h: number) => dueShops(db, day("19").getTime() + h * 3_600_000).length;
    expect([at(0.5), at(1.1)]).toEqual([0, 1]);
    db.prepare("UPDATE shops SET status = 'rate_limited'").run();
    expect([at(1.1), at(6.1)]).toEqual([0, 1]);
  });
  it("jimgina qayta hisoblash xabar yaratmaydi", () => expect(raiseAlerts(db, repo().shops()[0]!, "x", true)).toBe(0));
});

describe("Uzum havolasi", () => {
  it.each([
    ["https://uzum.uz/ru/product/zhenskoe-kolco-2698152?skuId=9875277&utm_source=x", 2698152, 9875277, "https://uzum.uz/ru/product/zhenskoe-kolco-2698152?skuId=9875277", "zhenskoe kolco"],
    ["Mana: uzum.uz/uz/product/termos-1-litr-55 zo'r", 55, null, "https://uzum.uz/uz/product/termos-1-litr-55", "termos 1 litr"],
    ["https://www.uzum.uz/product/123/", 123, null, "https://uzum.uz/product/123", ""],
  ])("%s", (text, product, sku, url, name) => expect(readLink(text)).toEqual({ product, sku, url, name }));
  it.each(["", "https://uzum.uz/", "https://uzum.uz.evil.com/product/x-5", "https://evil.com/?u=https:uzum.uz/product/x-5", "https://uzum.uz/uz/category/kiyim-77", "https://uzum.uz@evil.com/product/x-5", "javascript:alert(1)//uzum.uz/product/x", "https://uzum.uz/product/x-0"])("rad: %s", (text) => {
    const got = readLink(text);
    if (got) expect(got.url).toMatch(/^https:\/\/uzum\.uz\//);
    if (!text.includes("evil.com/?u")) expect(got).toBeNull();
  });
});

it("namunada ham hamma holat bor: foydali tavsiya, ergashmaslik, tahlil", () => {
  const now = new Date("2026-12-19T10:00:00Z");
  const s = statistics(testShop(now), now);
  expect(s.week!.sum).toBeGreaterThan(0);
  expect(s.best.length).toBeGreaterThan(0);
  expect(s.changes.some((c) => c.effect)).toBe(true);
  expect(s.month!.items.some((i) => i.kept < 0)).toBe(true);
  expect(s.month!.items.find((i) => i.title.startsWith("Yozuv"))!.kept).toBeGreaterThan(0);
  expect(new Set(testAlerts(now).map((a) => a.kind))).toEqual(new Set(["loss", "attention", "old_price", "rival", "rival_floor"]));
});
