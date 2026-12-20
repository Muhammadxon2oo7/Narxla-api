import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { advise, type Situation } from "@/core/advice";
import { floorPrice, type CostInputs } from "@/core/calc";
import { RATING, scaled, worth, type OwnSigns, type WorthPeer } from "@/core/worth";
import { translator } from "@/i18n";
import { adviceText, fromLine } from "@/i18n/advice";

const peer = (price: number, o: Partial<WorthPeer> = {}): WorthPeer => ({ price, orders: 50, week: 5, reviews: 20, rating: 46, photos: 5, kinds: 2, out: 0, ...o });
const market = [80_000, 90_000, 100_000, 110_000, 120_000].map((p) => peer(p));
const even: OwnSigns = { reviews: 20, rating: 46 };

describe("bozorga mos narx", () => {
  it("to'rttadan kam o'xshash bilan narx aytilmaydi", () => {
    expect(worth(even, market.slice(0, 3))).toBeNull();
  });
  it("asos o'xshashlarning oddiy o'rtasi: buyurtma ham, rasm ham uni surmaydi", () => {
    expect(worth(even, market)).toMatchObject({ price: 100_000, low: 90_000, mid: 100_000, high: 110_000, lift: 1, peers: 5 });
    expect(worth({}, market)).toMatchObject({ price: 100_000, rating: null });
    expect(worth({}, [peer(80_000, { orders: 5_000, reviews: 900, photos: 12 }), ...market.slice(1)])!.mid).toBe(100_000);
  });
  it("reyting o'lchangan farqqa suradi, oraliqdan chiqmaydi", () => {
    const at = (rating: number) => worth({ reviews: 20, rating }, market)!;
    expect(at(47).price).toBe(Math.round((100_000 * Math.exp(RATING.per / 10)) / 100) * 100);
    expect(at(47).rating).toEqual({ own: 47, them: 46, som: at(47).price - 100_000 });
    expect(at(44).price).toBeLessThan(100_000);
    expect([at(50).price, at(10).price]).toEqual([110_000, 90_000]);
  });
  it("beshtadan kam sharhli reyting hisobga olinmaydi, o'zida ham, o'xshashida ham", () => {
    expect(worth({ reviews: 2, rating: 50 }, market)).toMatchObject({ price: 100_000, rating: null });
    expect(worth({ reviews: 20, rating: 50 }, market.map((p) => ({ ...p, reviews: 3 })))).toMatchObject({ price: 100_000, rating: null });
  });
  it("qaysi do'kondan nechta tovar olingani aytiladi, ko'pi oldin", () => {
    const w = worth(even, market.map((p, i) => ({ ...p, source: i < 2 ? "olcha" : "uzum" })))!;
    expect(w.from).toEqual([{ source: "uzum", n: 3 }, { source: "olcha", n: 2 }]);
    expect(fromLine(translator("uz"), w.from)).toBe("Uzum Market 3 ta, Olcha 2 ta");
  });
  it("qoldiq kuni aytiladi, narxga qo'shilmaydi", () => {
    expect(worth({ ...even, days: 3 }, market)).toMatchObject({ price: 100_000, days: 3 });
  });
  it("narx har doim oraliqda va reyting qo'shgani aynan farqqa teng", () => {
    const sign = fc.record({ reviews: fc.nat(900), rating: fc.integer({ min: 10, max: 50 }) });
    fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: 1_000, max: 900_000 }), sign), { minLength: 4, maxLength: 24 }), sign, fc.double({ min: 1, max: 3, noNaN: true }), (list, own, k) => {
      const peers = list.map(([p, s]) => peer(p, s));
      for (const w of [worth(own, peers)!, scaled(worth(own, peers)!, k)]) {
        expect(w.price).toBeGreaterThanOrEqual(w.low - 100);
        expect(w.price).toBeLessThanOrEqual(w.high + 100);
        expect(w.mid + (w.rating?.som ?? 0)).toBe(w.price);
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
    const strong = worth({ reviews: 900, rating: 50 }, market);
    const [plain, up] = [advise(at({ price: 112_000, rivals, market: null })), advise(at({ price: 112_000, rivals, market: strong }))];
    expect(plain).toMatchObject({ kind: "move", price: 99_000 });
    expect(up).toMatchObject({ kind: "move", above: true });
    expect(up.kind === "move" && up.price > 99_000 && up.price <= 110_000).toBe(true);
    expect(advise(at({ price: 112_000, rivals, market: worth({ reviews: 20, rating: 40 }, market) }))).toMatchObject({ price: 99_000 });
  });
});
