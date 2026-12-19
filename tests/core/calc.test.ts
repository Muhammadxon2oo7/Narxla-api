import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import golden from "../golden/golden.json";
import { breakdown, COST_KEYS, exactProfit, floorPrice, maxCost, priceForMargin, type CostInputs } from "@/core/calc";
import { Frac, InputError } from "@/core/money";

const inputs = fc.record({
  cost: fc.integer({ min: 0, max: 20_000_000 }),
  commission: fc.integer({ min: 0, max: 3_500 }),
  logistics: fc.integer({ min: 0, max: 50_000 }),
  ads: fc.integer({ min: 0, max: 3_000 }),
  tax: fc.integer({ min: 0, max: 1_200 }),
  returns: fc.integer({ min: 0, max: 5_000 }),
  returnCost: fc.integer({ min: 0, max: 50_000 }),
  unsellable: fc.integer({ min: 0, max: 10_000 }),
  payoutFee: fc.constantFrom(0, 100, 150, 250),
  other: fc.integer({ min: 0, max: 50_000 }),
  capitalMonthly: fc.integer({ min: 0, max: 1_000 }),
  capitalDays: fc.integer({ min: 0, max: 180 }),
}) satisfies fc.Arbitrary<CostInputs>;
const price = fc.integer({ min: 0, max: 50_000_000 });

describe("oltin misollar: mustaqil sanab chiqilgan hisob bilan bir xil", () => {
  it.each(golden)("$name", (g) => {
    expect(breakdown(g.inputs, g.price).profit).toBe(g.profit);
    const floor = floorPrice(g.inputs);
    expect(floor.ok ? floor.price : null).toBe(g.floor);
    const target = priceForMargin(g.inputs, 2_000);
    expect(target.ok ? target.price : null).toBe(g.forMargin20);
  });
});

describe("har qanday kirishda saqlanadigan xossalar", () => {
  it("ro'yxatdagi xarajatlar va foyda yig'indisi narxga so'migacha teng", () => {
    fc.assert(
      fc.property(inputs, price, (i, p) => {
        const b = breakdown(i, p);
        const sum = COST_KEYS.reduce((s, k) => s + b.parts[k], 0);
        expect(sum + b.profit).toBe(p);
      }),
    );
  });

  it("eng past narxda zarar yo'q, undan bir qadam pastda zarar bor", () => {
    fc.assert(
      fc.property(inputs, (i) => {
        const f = floorPrice(i);
        fc.pre(f.ok && f.price > 0);
        if (!f.ok) return;
        expect(f.price % 100).toBe(0);
        expect(breakdown(i, f.price).profit).toBeGreaterThanOrEqual(0);
        expect(exactProfit(i, f.price - 100).sign).toBe(-1);
      }),
    );
  });

  it("narx oshsa foyda kamaymaydi (foizlar 100% dan kam bo'lsa)", () => {
    fc.assert(
      fc.property(inputs, price, fc.integer({ min: 1, max: 1_000_000 }), (i, p, up) => {
        fc.pre(floorPrice(i).ok);
        expect(exactProfit(i, p + up).cmp(exactProfit(i, p))).toBe(1);
      }),
    );
  });

  it("har qaysi xarajat oshsa, eng past narx tushmaydi", () => {
    const keys = ["cost", "commission", "logistics", "ads", "tax", "returns", "returnCost", "unsellable", "other"] as const;
    fc.assert(
      fc.property(inputs, fc.constantFrom(...keys), fc.integer({ min: 1, max: 200 }), (i, k, up) => {
        const a = floorPrice(i);
        const more = { ...i, [k]: i[k] + up };
        fc.pre(k !== "unsellable" || more.unsellable <= 10_000);
        const b = floorPrice(more);
        if (!a.ok) expect(b.ok).toBe(false);
        else if (b.ok) expect(b.price).toBeGreaterThanOrEqual(a.price);
      }),
    );
  });

  it("kerakli foyda bilan topilgan narx o'sha foydani beradi", () => {
    fc.assert(
      fc.property(inputs, fc.integer({ min: 0, max: 5_000 }), (i, m) => {
        const r = priceForMargin(i, m);
        fc.pre(r.ok);
        if (!r.ok) return;
        expect(exactProfit(i, r.price).cmp(Frac.of(r.price * m, 10_000))).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it("'qanchaga olsam' javobi 'qanchaga sotsam' javobi bilan mos", () => {
    fc.assert(
      fc.property(inputs, fc.integer({ min: 100, max: 5_000_000 }), fc.integer({ min: 0, max: 3_000 }), (i, p, m) => {
        const c = maxCost(i, p, m);
        fc.pre(c !== null);
        const back = priceForMargin({ ...i, cost: c! }, m);
        expect(back.ok).toBe(true);
        if (back.ok) expect(back.price).toBeLessThanOrEqual(Math.ceil(p / 100) * 100);
      }),
    );
  });
});

describe("chekka holatlar", () => {
  const base = golden[0]!.inputs as CostInputs;
  it("foizlar yig'indisi 100% va undan ko'p bo'lsa, raqam o'rniga sabab qaytadi", () => {
    expect(floorPrice({ ...base, commission: 9_400 })).toEqual({ ok: false, reason: "percent_too_high" });
    expect(priceForMargin(base, 6_850)).toEqual({ ok: false, reason: "percent_too_high" });
  });
  it("juda katta narx ham raqam o'rniga sabab qaytaradi", () => {
    expect(priceForMargin({ ...base, cost: 900_000_000 }, 5_000)).toEqual({ ok: false, reason: "price_too_high" });
  });
  it.each([
    ["manfiy", { cost: -1 }],
    ["kasr", { cost: 10.5 }],
    ["NaN", { cost: Number.NaN }],
    ["cheksiz", { logistics: Number.POSITIVE_INFINITY }],
    ["100% dan katta foiz", { commission: 10_001 }],
    ["hammasi qaytadi", { returns: 10_000 }],
  ])("noto'g'ri kirish rad etiladi: %s", (_n, bad) => {
    expect(() => floorPrice({ ...base, ...bad })).toThrow(InputError);
  });
  it("bozor narxi yetkazish pulini ham qoplamasa, 'olmang' degan javob (null)", () => {
    expect(maxCost(base, 5_000, 2_000)).toBeNull();
  });
});
