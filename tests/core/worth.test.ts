import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { advise, type Situation } from "@/core/advice";
import { floorPrice, type CostInputs } from "@/core/calc";
import { scaled, worth, type OwnSigns, type WorthPeer } from "@/core/worth";
import { translator } from "@/i18n";
import { adviceText } from "@/i18n/advice";

const peer = (price: number, o: Partial<WorthPeer> = {}): WorthPeer => ({ price, orders: 50, week: 5, reviews: 20, rating: 46, photos: 5, kinds: 2, out: 0, score: 80, ...o });
const market = [80_000, 90_000, 100_000, 110_000, 120_000].map((p) => peer(p));
const even: OwnSigns = { orders: 50, week: 5, reviews: 20, rating: 46, photos: 5, kinds: 2, out: 0 };

describe("bozorga mos narx", () => {
  it("to'rttadan kam o'xshash bilan narx aytilmaydi", () => {
    expect(worth(even, market.slice(0, 3))).toBeNull();
  });
  it("belgilari o'rtacha yoki noma'lum tovarga o'rtacha narx chiqadi", () => {
    expect(worth(even, market)).toMatchObject({ price: 100_000, mid: 100_000, strength: 0, peers: 5 });
    expect(worth({}, market)).toMatchObject({ price: 100_000, traits: [] });
  });
  it("reyting va buyurtma kuchli bo'lsa yuqoriroq, kuchsiz bo'lsa pastroq, oraliqdan chiqmaydi", () => {
    const strong = worth({ ...even, orders: 900, reviews: 300, week: 60, rating: 50, photos: 12 }, market)!;
    const weak = worth({ ...even, orders: 0, reviews: 0, week: 0, rating: null, photos: 1 }, market)!;
    expect(strong.price).toBeGreaterThan(100_000);
    expect(weak.price).toBeLessThan(100_000);
    expect([strong.price <= strong.high, weak.price >= weak.low]).toEqual([true, true]);
  });
  it("ko'p buyurtma olgan tovarning narxi ko'proq gapiradi", () => {
    expect(worth({}, [peer(80_000, { orders: 5_000 }), ...market.slice(1)])!.mid).toBeLessThan(100_000);
  });
  it("tez tugayotgan qoldiq narxni ko'taradi, yillab yotadigani tushiradi", () => {
    const days = (n: number) => worth({ ...even, days: n }, market)!.price;
    expect(days(3)).toBeGreaterThan(100_000);
    expect(days(40)).toBe(100_000);
    expect(days(400)).toBeLessThan(100_000);
  });
  it("arzon sotilayotgan tovarning ko'p buyurtmasi narxni ko'tarishga asos emas, reytingi esa asos", () => {
    const busy: OwnSigns = { ...even, orders: 5_000, reviews: 900, week: 90 };
    const [low, same] = [worth({ ...busy, price: 60_000 }, market)!, worth({ ...busy, price: 100_000 }, market)!];
    expect(low.price).toBe(100_000);
    expect(low.traits.filter((t) => t.held).map((t) => t.id).sort()).toEqual(["orders", "reviews", "week"]);
    expect(same.price).toBeGreaterThan(100_000);
    expect(same.traits.some((t) => t.held)).toBe(false);
    expect(worth({ ...busy, price: 60_000, rating: 50 }, market)!.price).toBeGreaterThan(100_000);
    // Kam buyurtma esa narxi arzon bo'lsa ham pastga tortaveradi.
    expect(worth({ ...even, orders: 0, price: 60_000 }, market)!.price).toBeLessThan(100_000);
  });
  it("uchtadan kam sharhli reyting hisobga olinmaydi", () => {
    expect(worth({ ...even, reviews: 2, rating: 50 }, market)!.traits.some((x) => x.id === "rating")).toBe(false);
  });
  it("omillar yig'indisi o'rtacha narxdan farqqa aynan teng, narx har doim oraliqda", () => {
    const sign = fc.record({ orders: fc.nat(5_000), week: fc.nat(200), reviews: fc.nat(900), rating: fc.integer({ min: 10, max: 50 }), photos: fc.nat(15), kinds: fc.integer({ min: 1, max: 30 }) });
    fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: 1_000, max: 900_000 }), sign), { minLength: 4, maxLength: 24 }), sign, fc.option(fc.nat(900)), fc.double({ min: 1, max: 3, noNaN: true }), (list, own, days, k) => {
      for (const w of [worth({ ...own, days }, list.map(([p, s]) => peer(p, s)))!, scaled(worth(own, list.map(([p, s]) => peer(p, s)))!, k)]) {
        expect(w.price).toBeGreaterThanOrEqual(w.low - 100);
        expect(w.price).toBeLessThanOrEqual(w.high + 100);
        expect(w.traits.length === 0 ? w.price : w.mid + w.traits.reduce((s, t) => s + t.som, 0)).toBe(w.price);
      }
    }));
  });
});

const inputs: CostInputs = { cost: 50_000, commission: 1_500, logistics: 6_000, ads: 500, tax: 100, returns: 500, returnCost: 6_000, unsellable: 0, payoutFee: 0, other: 0, capitalMonthly: 0, capitalDays: 0 };
const floor = (() => { const f = floorPrice(inputs); if (!f.ok) throw new Error(); return f.price; })();
const now = Date.parse("2026-12-19T10:00:00Z");
const at = (o: Partial<Situation> = {}): Situation => ({ inputs, price: 130_000, dayStart: o.price ?? 130_000, movesToday: 0, rule: "cheaper", margin: 1_000, rivals: [], now, market: worth(even, market), ...o });
const rival = (price: number) => ({ price, prev: null, changed_at: null, seen_at: new Date(now).toISOString(), in_stock: true });

describe("raqobatchi kuzatilmagan tovarga tavsiya", () => {
  it("o'xshashlaridan chiqqan narx, kunlik chegara bilan", () => {
    expect(advise(at({ price: 112_000 }))).toMatchObject({ kind: "move", price: 100_000, by: "market", mid: 100_000, rival: null, limited: false });
    expect(advise(at())).toMatchObject({ kind: "move", price: 110_500, limited: true });
  });
  it("farqi 5 foizdan kam bo'lsa, tegilmaydi", () => {
    expect(advise(at({ price: 103_000 }))).toEqual({ kind: "stay", rival: 100_000, by: "market" });
  });
  it("tannarxsiz ham narx aytiladi va tekshirilmagani yoziladi", () => {
    const a = advise(at({ inputs: null }));
    expect(a).toEqual({ kind: "fair", price: 110_500, fit: 100_000, limited: true, mid: 100_000, rival: null });
    expect(advise(at({ inputs: null, price: 112_000 }))).toMatchObject({ kind: "fair", price: 100_000, limited: false });
    expect(adviceText(translator("uz"), a)!.text).toContain("Tannarxini yozsangiz");
    expect(advise(at({ inputs: null, market: null }))).toEqual({ kind: "no_data" });
    expect(advise(at({ inputs: null, rivals: [rival(92_000)] }))).toMatchObject({ kind: "fair", fit: 92_000, rival: 92_000 });
  });
  it("bozordan ikki baravar arzon tovarga birdan ikki baravar narx aytilmaydi, kunlik qadam aytiladi", () => {
    const up = advise(at({ inputs: null, price: 50_000 }));
    expect(up).toMatchObject({ kind: "fair", price: 57_500, fit: 100_000, limited: true });
    expect(adviceText(translator("uz"), up)!.text).toContain("birdan ko\u02BBtarmang");
    expect(adviceText(translator("uz"), advise(at({ inputs: null })))!.text).toContain("birdan tushirmang");
    // Bugungi qadam qo'yildi: yana bugun emas, ertaga davom etadi.
    expect(advise(at({ inputs: null, price: 57_500, dayStart: 50_000 }))).toEqual({ kind: "wait", price: 66_100 });
  });
  it("zarar chegarasidan pastga tushmaydi, bozor undan arzon bo'lsa shu aytiladi", () => {
    const cheap = worth({}, [40_000, 45_000, 50_000, 55_000].map((p) => peer(p)));
    expect(advise(at({ price: 100_000, market: cheap }))).toEqual({ kind: "below_floor", price: floor, rival: cheap!.mid, by: "market" });
  });
  it("xohlagan foyda bozordan yuqorida bo'lsa, oraliq ichida shu tomonga suriladi", () => {
    const a = advise(at({ price: 95_000, margin: 2_500 }));
    expect(a).toMatchObject({ kind: "move", held: true });
    expect(a.kind === "move" && a.price > 100_000 && a.price <= worth(even, market)!.high).toBe(true);
  });
  it("foyda qoidasi tanlansa, bozor aralashmaydi", () => {
    expect(advise(at({ rule: "keep" }))).not.toHaveProperty("by");
  });
  it("kuchli tovar eng arzon raqobatchiga tenglashmaydi, kuchsizi avvalgidek", () => {
    const rivals = [rival(100_000), rival(110_000), rival(118_000)];
    const strong = worth({ ...even, orders: 5_000, reviews: 900, week: 90, rating: 50 }, market);
    const [plain, up] = [advise(at({ price: 112_000, rivals, market: null })), advise(at({ price: 112_000, rivals, market: strong }))];
    expect(plain).toMatchObject({ kind: "move", price: 99_000 });
    expect(up).toMatchObject({ kind: "move", above: "orders" });
    expect(up.kind === "move" && up.price > 99_000 && up.price < 110_000).toBe(true);
    expect(advise(at({ price: 112_000, rivals, market: worth({ ...even, orders: 0, reviews: 0, week: 0 }, market) }))).toMatchObject({ price: 99_000 });
  });
});
