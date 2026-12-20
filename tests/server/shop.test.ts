import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db";
import { createLocalUser, ownerRepo, userByTelegram, type Shop } from "@/db/repo";
import { board, productView } from "@/server/board";
import { missingCosts } from "@/server/costs";
import { doubtfulCost, knownCost, resolveInputs, sizeMissing } from "@/server/inputs";
import { closeSession, createLoginLink, openSession, sessionUser, useLoginLink } from "@/server/session";
import { testShop } from "../fixtures/shop";
import { categoryByName, dueShops, raiseAlerts, readShop, readShops, syncShop } from "@/sync/shop";
import { categories } from "@/tariffs";
import { UzumError, type UzumReader } from "@/uzum/client";
import type { UzumProduct, UzumSku, UzumSoldSku } from "@/uzum/schema";

const sku = (skuId: number, price: number, o: Partial<UzumSku> = {}): UzumSku => ({
  skuId, skuTitle: null, skuFullTitle: null, characteristics: "ko'k", price, purchasePrice: null, commission: 25.5, dimensionalGroup: null,
  returnedPercentage: null, quantityActive: 3, quantityFbs: 1, quantitySold: 0, quantityReturned: 0, archived: false, blocked: false, skuDimension: null, specialOffer: null, ...o,
});
const product = (id: number, ...skuList: UzumSku[]): UzumProduct => ({ productId: id, title: `Tovar ${id}`, category: "Термосы", commission: null, rating: null, status: null, skuList });
const sold = (skuId: number, o: Partial<UzumSoldSku> = {}): UzumSoldSku => ({ skuId, amount: 4, amountReturns: 0, sellPrice: 400_000, commission: 102_000, logisticDeliveryFee: 24_000, purchasePrice: null, ...o });
const reader = (products: UzumProduct[] | UzumError, sales: UzumSoldSku[] | UzumError = []): UzumReader => ({
  shops: async () => [],
  products: async () => { if (products instanceof UzumError) throw products; return products; },
  sales: async () => { if (sales instanceof UzumError) throw sales; return sales; },
});

let db: Db;
let alice: number;
let bob: number;
const shopOf = (user: number, ext = 10): Shop => {
  const repo = ownerRepo(db, user);
  return repo.shop(repo.saveShop(ext, "Do'kon", "shifr"))!;
};
const at = (s: string) => new Date(`${s}T06:00:00Z`);
beforeEach(() => {
  db = openDb(":memory:");
  alice = createLocalUser(db);
  bob = createLocalUser(db);
});

describe("yig'ish", () => {
  it("ikki marta ishga tushsa ham takror yozuv chiqmaydi", async () => {
    const shop = shopOf(alice);
    const r = reader([product(1, sku(11, 100_000), sku(12, 90_000))], [sold(11)]);
    await syncShop(db, shop, { reader: r, now: at("2026-12-19") });
    await syncShop(db, shop, { reader: r, now: at("2026-12-19") });
    const repo = ownerRepo(db, alice);
    const list = repo.products();
    expect(list).toHaveLength(2);
    expect(repo.history(list[0]!.id)).toHaveLength(1);
    expect(list[0]).toMatchObject({ price: 100_000, stock: 4, sold30: 4, fact_commission: 2_550, fact_logistics: 6_000, uzum_commission: 2_550 });
    expect(list[1]).toMatchObject({ sold30: 0, fact_commission: null });
  });
  it("bir vaqtda kelgan ikki navbat do'konni bir marta o'qiydi", async () => {
    const shop = shopOf(alice);
    let asked = 0;
    const r = reader([product(1, sku(11, 100_000))]);
    const slow: UzumReader = { ...r, products: async (id) => { asked++; await new Promise((x) => setTimeout(x, 5)); return r.products(id); } };
    const since = new Date();
    const [a, b] = await Promise.all([readShop(db, alice, shop.id, since, { reader: slow }), readShop(db, alice, shop.id, since, { reader: slow })]);
    expect([a?.status, b]).toEqual(["ok", null]);
    expect(await readShop(db, alice, shop.id, since, { reader: slow })).toBeNull();
    expect(asked).toBe(1);
    expect(await readShop(db, bob, shop.id, new Date(Date.now() + 1_000), { reader: slow })).toBeNull();
    expect((await readShop(db, alice, shop.id, new Date(Date.now() + 1_000), { reader: slow }))?.status).toBe("ok");
    expect(asked).toBe(2);
  });
  it("yangi ulangan do'konlarning tovarlari sotuvlar o'qilishini kutmaydi", async () => {
    const [a, b] = [shopOf(alice, 10), shopOf(alice, 20)];
    const asked: string[] = [];
    let open = () => {};
    const wait = new Promise<void>((r) => (open = r));
    const slow: UzumReader = { shops: async () => [], products: async (id) => { asked.push(`tovar ${id}`); return [product(id, sku(id + 1, 100_000), sku(id + 2, 90_000, { quantityActive: 0, quantityFbs: 0 }))]; }, sales: async (id) => { asked.push(`sotuv ${id}`); await wait; return [sold(id + 1)]; } };
    const running = readShops(db, alice, [a.id, b.id], new Date(), { reader: slow });
    await new Promise((r) => setTimeout(r, 5));
    const repo = ownerRepo(db, alice);
    expect(asked).toEqual(["tovar 10", "tovar 20", "sotuv 10"]);
    expect(repo.products().filter((p) => p.active === 1).map((p) => [p.shop_id, p.price, p.sold30])).toEqual([[a.id, 100_000, null], [b.id, 100_000, null]]);
    expect(repo.shops().map((s) => s.status)).toEqual(["new", "new"]);
    open();
    expect((await running).map((r) => r.status)).toEqual(["ok", "ok"]);
    expect(repo.products().filter((p) => p.active === 1).map((p) => p.sold30)).toEqual([4, 4]);
  });
  it("birinchi o'qishda sotuvlar ochilmasa, tugagan turlar ro'yxatga chiqmaydi", async () => {
    const shop = shopOf(alice);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000), sku(12, 90_000, { quantityActive: 0, quantityFbs: 0 }))], new UzumError("unavailable")) });
    expect(ownerRepo(db, alice).products().filter((p) => p.active === 1).map((p) => p.external_sku)).toEqual([11]);
  });
  it("Uzum yozgan jami sotuv, qaytgani va reyting saqlanadi, baholanmagani noma'lum", async () => {
    const shop = shopOf(alice);
    await syncShop(db, shop, { reader: reader([{ ...product(1, sku(11, 100_000, { quantitySold: 312, quantityReturned: 5 })), rating: "4.8" }, { ...product(2, sku(21, 5_000, { quantitySold: null })), rating: "0.0" }]) });
    const [a, b] = ownerRepo(db, alice).products();
    expect(a).toMatchObject({ sold_all: 312, returned_all: 5, rating: 48 });
    expect(b).toMatchObject({ sold_all: null, returned_all: 0, rating: null });
  });
  it("bir xil nomli toifa komissiyasi bilan ajratiladi, bittaga tushmasa tanlanmaydi", () => {
    const groups = [...Map.groupBy(categories(), (c) => c.path.at(-1)!).values()];
    const same = groups.find((g) => g.length > 1 && g.some((c) => c.rates.fbo !== null && g.filter((x) => Object.values(x.rates).includes(c.rates.fbo)).length === 1))!;
    const one = same.find((c) => c.rates.fbo !== null && same.filter((x) => Object.values(x.rates).includes(c.rates.fbo)).length === 1)!;
    expect(categoryByName(one.path.at(-1)!)).toBeNull();
    expect(categoryByName(`  ${one.path.at(-1)!.toUpperCase()} `, one.rates.fbo)).toBe(one.id);
    expect(categoryByName(one.path.at(-1)!, 1)).toBeNull();
  });
  it("tugagan, to'xtatilgan va arxivdagi turlar ro'yxatni to'ldirmaydi", async () => {
    const shop = shopOf(alice);
    const gone = { quantityActive: 0, quantityFbs: 0 };
    const list = [product(1, sku(11, 100_000), sku(12, 100_000, gone), sku(13, 100_000, gone), sku(14, 100_000, { blocked: true })), { ...product(2, sku(21, 5_000)), status: { value: "ARCHIVED" } }];
    await syncShop(db, shop, { reader: reader(list, [sold(13)]) });
    const repo = ownerRepo(db, alice);
    expect(repo.products().map((p) => p.external_sku)).toEqual([11, 13]);
    expect(repo.resting()).toBe(2);
    expect(db.prepare("SELECT count(*) n FROM price_days").get()).toEqual({ n: 2 });
  });
  it("tugagan tur qayta kelsa, tannarxi joyida turadi", async () => {
    const shop = shopOf(alice);
    const repo = ownerRepo(db, alice);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000))]) });
    repo.setCost(repo.products()[0]!.id, 50_000, "hand");
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000, { quantityActive: 0, quantityFbs: 0 }))]) });
    expect(repo.products()).toEqual([]);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000))]) });
    expect(repo.products()[0]!.cost).toBe(50_000);
  });
  it("xarid narxi, qadoq hajmi va aksiya Uzumdan olinadi", async () => {
    const shop = shopOf(alice);
    const now = at("2026-12-19");
    const offer = { inOffer: false, mechanicPrice: 90_000, endDate: at("2026-12-25").getTime(), promoName: "Hafta" };
    const size = { length: 250, width: 180, height: 100 };
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000, { skuDimension: size, specialOffer: offer }), sku(12, 100_000, { skuDimension: { length: 0, width: 0, height: 0 } }))], [sold(11, { purchasePrice: 240_000 })]), now });
    const [a, b] = ownerRepo(db, alice).products();
    expect(a).toMatchObject({ uzum_cost: 60_000, uzum_litres: 5, promo_price: 90_000, promo_name: "Hafta", promo_in: 0 });
    const user = ownerRepo(db, alice).user()!;
    expect(resolveInputs(a!, user)).toMatchObject({ inputs: { cost: 60_000, commission: 2_550, logistics: 6_250 }, origins: { cost: "uzum", logistics: "uzum" }, approximate: false });
    expect(sizeMissing(b!)).toBe(true);
    expect(resolveInputs({ ...b!, cost: 1 }, user).inputs!.logistics).toBe(50_000);
    // Uzum keyin xarid narxini bermasa ham, bilganimiz qoladi.
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000))]), now: at("2026-12-26") });
    expect(ownerRepo(db, alice).products()[0]).toMatchObject({ uzum_cost: 60_000, promo_price: null });
  });
  it("bitta tovarning ko'p turi zararga tushsa ham xabar bitta", async () => {
    const shop = shopOf(alice);
    const kinds = [11, 12, 13].map((i) => sku(i, 50_000));
    await syncShop(db, shop, { reader: reader([product(1, ...kinds)]) });
    const repo = ownerRepo(db, alice);
    for (const p of repo.products()) repo.setCost(p.id, 60_000, "hand");
    await syncShop(db, shop, { reader: reader([product(1, ...kinds)]) });
    expect(repo.alerts().map((a) => a.kind)).toEqual(["loss"]);
  });
  it("kabinetdagi xarid narxi sotuv narxiga mos kelmasa, zarar deyilmaydi: egasidan so'raladi", async () => {
    const shop = shopOf(alice);
    // Haqiqiy do'kondagi holat: 99 000 ga sotiladi, kabinetda ham 99 000. Yana birida 1 so'm.
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 99_000, { purchasePrice: 99_000 })), product(2, sku(21, 99_000, { purchasePrice: 1 })), product(3, sku(31, 99_000, { purchasePrice: 40_000 }))]) });
    const repo = ownerRepo(db, alice);
    const user = repo.user()!;
    expect(repo.alerts()).toEqual([]);
    const [a, b, c] = [11, 21, 31].map((id) => repo.products().find((p) => p.external_sku === id)!);
    expect([a, b, c].map((p) => [doubtfulCost(p!), knownCost(p!), resolveInputs(p!, user).missing])).toEqual([[99_000, null, ["cost"]], [1, null, ["cost"]], [null, 40_000, []]]);
    expect(missingCosts(repo.products()).map((x) => x.cabinet).sort()).toEqual([1, 99_000]);
    // Avval shu son bilan chiqqan "zarar" xabari ham ko'rsatilmaydi, yuborilmaydi va sanalmaydi.
    for (const p of [a!, c!]) db.prepare("INSERT INTO alerts (user_id, shop_id, product_id, kind, price, floor, profit, created_at) VALUES (?, ?, ?, 'loss', 99000, 150000, -5000, ?)").run(alice, shop.id, p.id, new Date().toISOString());
    expect(repo.alerts().map((x) => x.product_id)).toEqual([c!.id]);
    expect(repo.unseen()).toBe(1);
    // Egasi o'zi tasdiqlasa, zarar ham hisoblanadi.
    repo.setCost(a!.id, 99_000, "hand");
    expect(resolveInputs(repo.product(a!.id)!, user).inputs!.cost).toBe(99_000);
  });
  it("kun ichidagi eng past narx saqlanadi", async () => {
    const shop = shopOf(alice);
    for (const p of [100_000, 80_000, 95_000]) await syncShop(db, shop, { reader: reader([product(1, sku(11, p))]), now: at("2026-12-19") });
    const repo = ownerRepo(db, alice);
    expect(repo.history(repo.products()[0]!.id)).toEqual([{ day: "2026-12-19", low: 80_000, high: 100_000, last: 95_000, stock: 4 }]);
  });
  it("sotuvlar ochilmasa, narx yangilanadi va savdo soni 'noma'lum' bo'ladi, nol emas", async () => {
    const shop = shopOf(alice);
    const out = await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000))], new UzumError("unavailable")) });
    expect(out.status).toBe("ok");
    expect(ownerRepo(db, alice).products()[0]!.sold30).toBeNull();
  });
  it("Uzum uzilsa, oxirgi ma'lumot va uning vaqti joyida qoladi", async () => {
    const shop = shopOf(alice);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 100_000))]), now: at("2026-12-18") });
    const out = await syncShop(db, shop, { reader: reader(new UzumError("unavailable")), now: at("2026-12-19") });
    const repo = ownerRepo(db, alice);
    expect(out.status).toBe("unavailable");
    expect(repo.products()).toHaveLength(1);
    expect(repo.shop(shop.id)).toMatchObject({ status: "unavailable", synced_at: at("2026-12-18").toISOString() });
  });
  it("kalit bekor qilinsa, bir marta xabar beradi va urinishni to'xtatadi", async () => {
    const shop = shopOf(alice);
    const r = reader(new UzumError("bad_key"));
    await syncShop(db, shop, { reader: r, now: at("2026-12-18") });
    await syncShop(db, ownerRepo(db, alice).shop(shop.id)!, { reader: r, now: at("2026-12-19") });
    expect(ownerRepo(db, alice).alerts().map((a) => a.kind)).toEqual(["sync"]);
    expect(dueShops(db, at("2026-12-30").getTime())).toEqual([]);
  });
  it("sotuvdan olingan tovar ro'yxatdan yo'qoladi, tarixi qoladi", async () => {
    const shop = shopOf(alice);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 1_000)), product(2, sku(21, 2_000))]) });
    await syncShop(db, shop, { reader: reader([product(2, sku(21, 2_000))]) });
    expect(ownerRepo(db, alice).products().map((p) => p.external_sku)).toEqual([21]);
    expect(db.prepare("SELECT count(*) n FROM price_days").get()).toEqual({ n: 2 });
  });
  it("o'qish paytida do'kon uzilsa hech narsa yozilmaydi, raqami ham boshqaga berilmaydi", async () => {
    const old = shopOf(alice);
    let open = () => {};
    const wait = new Promise<void>((r) => (open = r));
    const slow: UzumReader = { ...reader([product(1, sku(11, 5_000))]), products: async () => { await wait; return [product(1, sku(11, 5_000))]; } };
    const running = syncShop(db, old, { reader: slow });
    ownerRepo(db, alice).removeShop(old.id);
    const fresh = shopOf(bob, 20);
    open();
    expect((await running).status).toBe("gone");
    expect(fresh.id).not.toBe(old.id);
    expect(ownerRepo(db, bob).products()).toEqual([]);
    expect(ownerRepo(db, bob).shop(fresh.id)!.status).toBe("new");
  });
  it("kalit almashsa, eski kalit bilan boshlangan o'qish natijasi tashlanadi", async () => {
    const shop = shopOf(alice);
    const r: UzumReader = { ...reader([]), products: async () => { ownerRepo(db, alice).saveShop(10, "Do'kon", "yangi shifr"); return [product(1, sku(11, 5_000))]; } };
    expect((await syncShop(db, shop, { reader: r })).status).toBe("gone");
    expect(ownerRepo(db, alice).products()).toEqual([]);
  });
  it("kuzatuv o'chirilgan tovar haqida xabar bo'lmaydi", async () => {
    const shop = shopOf(alice);
    const repo = ownerRepo(db, alice);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 120_000))]) });
    const id = repo.products()[0]!.id;
    repo.setCost(id, 50_000, "hand");
    raiseAlerts(db, shop, "x", true);
    expect(repo.muteProduct(id, true)).toBe(true);
    expect(ownerRepo(db, bob).muteProduct(id, true)).toBe(false);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 60_000))]) });
    expect(repo.alerts()).toEqual([]);
  });
  it("akkaunt o'chsa, bazada kalit, nom va suhbatdan iz qolmaydi", async () => {
    const dir = mkdtempSync(join(tmpdir(), "narxla-"));
    const file = join(dir, "t.db");
    const disk = openDb(file);
    const user = userByTelegram(disk, 77, "uz", "Iz Qoldirgan");
    const repo = ownerRepo(disk, user.id);
    const shop = repo.shop(repo.saveShop(10, "Yashirin dokon", "maxfiy-shifr-1234"))!;
    disk.prepare("INSERT INTO chats VALUES (77, '{\"cost\":58123}', 'x')").run();
    await syncShop(disk, shop, { reader: reader([{ ...product(1, sku(11, 5_000)), title: "Maxsus termos" }]) });
    repo.removeEverything();
    expect(disk.prepare("SELECT count(*) n FROM chats").get()).toEqual({ n: 0 });
    const bytes = ["", "-wal"].map((s) => readFileSync(file + s).toString("latin1")).join("");
    for (const trace of ["maxfiy-shifr", "Yashirin", "Maxsus termos", "Iz Qoldirgan", "58123"]) expect(bytes).not.toContain(trace);
    disk.close();
    rmSync(dir, { recursive: true });
  });
  it("toifa nomi jadvalda yagona bo'lsa bog'lanadi", async () => {
    await syncShop(db, shopOf(alice), { reader: reader([product(1, sku(11, 1_000))]) });
    expect(ownerRepo(db, alice).products()[0]!.category_id).toBe(11931);
  });
});

describe("ogohlantirish", () => {
  const price = (p: number) => reader([product(1, sku(11, p))]);
  it("narx eng past chegaradan tushganda bir marta, tuzalib yana tushsa yana xabar beradi", async () => {
    const shop = shopOf(alice);
    const repo = ownerRepo(db, alice);
    await syncShop(db, shop, { reader: price(120_000), now: at("2026-12-01") });
    repo.setCost(repo.products()[0]!.id, 50_000, "hand");
    raiseAlerts(db, shop, "x", true);
    expect(repo.alerts()).toHaveLength(0);
    await syncShop(db, shop, { reader: price(70_000), now: at("2026-12-02") });
    await syncShop(db, shop, { reader: price(70_000), now: at("2026-12-03") });
    expect(repo.alerts()).toHaveLength(1);
    expect(repo.alerts()[0]).toMatchObject({ kind: "loss", price: 70_000 });
    expect(repo.alerts()[0]!.floor).toBeGreaterThan(70_000);
    expect(repo.alerts()[0]!.profit).toBeLessThan(0);
    await syncShop(db, shop, { reader: price(120_000), now: at("2026-12-04") });
    await syncShop(db, shop, { reader: price(70_000), now: at("2026-12-05") });
    expect(repo.alerts().map((a) => a.kind)).toEqual(["loss", "loss"]);
  });
  it("eski narx 30 kunlik eng past narxdan baland bo'lsa xabar beradi", async () => {
    const shop = shopOf(alice);
    const repo = ownerRepo(db, alice);
    for (let d = 1; d <= 9; d++) await syncShop(db, shop, { reader: price(119_000), now: at(`2026-12-0${d}`) });
    const id = repo.products()[0]!.id;
    repo.describeProduct(id, { old_price: 159_000 });
    await syncShop(db, shop, { reader: price(109_000), now: at("2026-12-10") });
    expect(repo.alerts()[0]).toMatchObject({ kind: "old_price", price: 159_000, lowest: 119_000 });
  });
});

describe("sotuvchilar bir-biridan ajratilgan", () => {
  it("boshqa odam tovar raqamini bilsa ham hech narsa qila olmaydi", async () => {
    const shop = shopOf(alice);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 1_000))]) });
    const id = ownerRepo(db, alice).products()[0]!.id;
    const other = ownerRepo(db, bob);
    expect(other.products()).toEqual([]);
    expect(other.product(id)).toBeUndefined();
    expect(other.history(id)).toEqual([]);
    expect(other.setCost(id, 5, "hand")).toBe(false);
    expect(other.describeProduct(id, { old_price: 5 })).toBe(false);
    expect(other.shop(shop.id)).toBeUndefined();
    expect(other.removeShop(shop.id)).toBe(false);
    expect(ownerRepo(db, alice).product(id)!.cost).toBeNull();
  });
  it("bir do'konni ikki kishi ulasa, ma'lumotlari aralashmaydi", async () => {
    await syncShop(db, shopOf(alice), { reader: reader([product(1, sku(11, 1_000))]) });
    await syncShop(db, shopOf(bob), { reader: reader([product(1, sku(11, 1_000))]) });
    const a = ownerRepo(db, alice);
    a.setCost(a.products()[0]!.id, 700, "hand");
    expect(ownerRepo(db, bob).products()[0]!.cost).toBeNull();
  });
  it("do'konni uzish kalit, tovar, tannarx, tarix va xabarlarni o'chiradi", async () => {
    const shop = shopOf(alice);
    await syncShop(db, shop, { reader: reader([product(1, sku(11, 1_000))]) });
    const repo = ownerRepo(db, alice);
    repo.setCost(repo.products()[0]!.id, 700, "hand");
    expect(repo.removeShop(shop.id)).toBe(true);
    for (const t of ["shops", "products", "costs", "price_days", "alerts"]) expect(db.prepare(`SELECT count(*) n FROM ${t}`).get(), t).toEqual({ n: 0 });
  });
});

describe("kirish", () => {
  it("sessiya ochiladi, yopiladi, muddati tugaydi; bazada token emas, izi turadi", () => {
    const t = openSession(db, alice, 0);
    expect(sessionUser(db, t, 1)).toBe(alice);
    expect(sessionUser(db, t, 31 * 86_400_000)).toBeNull();
    expect(JSON.stringify(db.prepare("SELECT * FROM sessions").all())).not.toContain(t);
    closeSession(db, t);
    expect(sessionUser(db, t, 1)).toBeNull();
    expect(sessionUser(db, undefined)).toBeNull();
  });
  it("kompyuter havolasi bir marta va 5 daqiqa ishlaydi", () => {
    const a = createLoginLink(db, alice, 0);
    expect(useLoginLink(db, a, 1)).toBe(alice);
    expect(useLoginLink(db, a, 2)).toBeNull();
    expect(useLoginLink(db, createLoginLink(db, alice, 0), 6 * 60_000)).toBeNull();
  });
  it("bitta Telegram hisobi bitta foydalanuvchi", () => expect(userByTelegram(db, 5).id).toBe(userByTelegram(db, 5).id));
});

describe("ko'rinish", () => {
  it("namuna do'kon hamma holatni ko'rsatadi", () => {
    const d = testShop(new Date("2026-12-19T10:00:00Z"));
    const b = board(d.user, d.products, d.history);
    expect(b.items.map((i) => `${i.state} ${i.title}`)).toMatchSnapshot();
    for (const n of Object.values(b.counts)) expect(n).toBeGreaterThan(0);
    expect(b.oldPriceRisks).toBe(1);
    expect(b.covered).toBe(12);
  });
  it("tannarx yo'q bo'lsa, raqam o'rniga nima yetishmasligi aytiladi", () => {
    const d = testShop();
    const v = productView(d.user, d.products.find((p) => p.cost === null)!, []);
    expect(v).toMatchObject({ state: "unknown", result: null, floor: null, missing: ["cost"] });
  });
});
