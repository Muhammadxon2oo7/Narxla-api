import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { advise, advisedPrice, DAY_LIMIT, RULES, type RivalPrice, type Situation } from "@/core/advice";
import { breakdown, floorPrice, type CostInputs } from "@/core/calc";
import { bestPrice, effectOf, type Day } from "@/core/insight";

const inputs: CostInputs = { cost: 50_000, commission: 1_500, logistics: 6_000, ads: 500, tax: 100, returns: 500, returnCost: 6_000, unsellable: 0, payoutFee: 0, other: 0, capitalMonthly: 0, capitalDays: 0 };
const floor = (() => { const f = floorPrice(inputs); if (!f.ok) throw new Error(); return f.price; })();
const now = Date.parse("2026-12-19T10:00:00Z");
const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
const rival = (price: number, o: Partial<RivalPrice> = {}): RivalPrice => ({ price, prev: null, changed_at: null, seen_at: ago(1), in_stock: true, ...o });
const at = (o: Partial<Situation> = {}): Situation => ({ inputs, price: 100_000, dayStart: o.price ?? 100_000, movesToday: 0, rule: "cheaper", margin: 2_000, rivals: [], now, ...o });

describe("narx tavsiyasi", () => {
  it("raqobatchidan 1 foiz past, 100 so'mga pastga yaxlitlanadi", () => {
    expect(advise(at({ rivals: [rival(95_050), rival(99_000)] }))).toMatchObject({ kind: "move", price: 94_000, rival: 95_050, limited: false });
    expect(advise(at({ rule: "same", rivals: [rival(95_050)] }))).toMatchObject({ kind: "move", price: 95_000 });
  });
  it("raqobatchidan allaqachon arzon bo'lsa, yana tushirishni aytmaydi", () => {
    expect(advise(at({ price: 99_500, rivals: [rival(100_000)] }))).toEqual({ kind: "stay", rival: 100_000 });
    expect(advise(at({ price: 100_000, rivals: [rival(100_000)] }))).toMatchObject({ kind: "move", price: 99_000 });
    expect(advise(at({ price: 100_000, rule: "same", rivals: [rival(100_050)] }))).toMatchObject({ kind: "stay" });
  });
  it("raqobatchi ancha qimmat bo'lsa, narxni ko'tarishni ham aytadi", () => {
    expect(advise(at({ rivals: [rival(110_000)] }))).toMatchObject({ kind: "move", price: 108_900 });
  });
  it("raqobatchi eng past narxdan arzon bo'lsa, ergashmaslikni aytadi", () => {
    expect(advise(at({ rivals: [rival(floor - 5_000)] }))).toEqual({ kind: "below_floor", price: floor, rival: floor - 5_000 });
  });
  it("bir kunda 15 foizdan ko'p o'zgartirmaydi, kun boshidagi narxdan hisoblaydi", () => {
    expect(advise(at({ price: 130_000, rivals: [rival(105_000)] }))).toMatchObject({ kind: "move", price: 110_500, limited: true });
    expect(advise(at({ price: 112_000, dayStart: 130_000, rivals: [rival(105_000)] }))).toMatchObject({ kind: "move", price: 110_500, limited: true });
  });
  it("zarardan chiqish kunlik chegaradan muhimroq", () => {
    expect(advise(at({ price: 60_000, rivals: [rival(90_000)] }))).toMatchObject({ kind: "move", price: floor });
  });
  it("kuniga 4 marta o'zgargan bo'lsa, ertaga qoldiradi; zararda turgan bo'lsa kutmaydi", () => {
    expect(advise(at({ movesToday: 4, rivals: [rival(95_000)] }))).toEqual({ kind: "wait", price: 94_000 });
    expect(advise(at({ movesToday: 4, price: 60_000, rivals: [rival(95_000)] })).kind).toBe("move");
  });
  it("narx birdan 40 foiz tushsa so'raydi, bir kundan keyin yoki kam tushsa so'ramaydi", () => {
    const fell = (prev: number, hours: number) => advise(at({ rivals: [rival(84_000, { prev, changed_at: ago(hours) })] })).kind;
    expect([fell(140_000, 2), fell(139_000, 2), fell(140_000, 25)]).toEqual(["ask", "move", "move"]);
  });
  it("birdan qimmatlashgan yoki siznikidan uch barobar qimmat narxga qarab ko'tarishni aytmaydi", () => {
    expect(advise(at({ rivals: [rival(150_000, { prev: 100_000, changed_at: ago(2) })] }))).toEqual({ kind: "ask", rival: 150_000, prev: 100_000 });
    expect(advise(at({ rivals: [rival(1_000_000)] }))).toEqual({ kind: "ask", rival: 1_000_000, prev: null });
    expect(advise(at({ rivals: [rival(130_000, { prev: 100_000, changed_at: ago(2) })] })).kind).toBe("move");
  });
  it("raqobatchi narxi shubhali bo'lsa ham, zarardan chiqish narxi aytiladi", () => {
    const out = { kind: "move", price: floor, doubt: true, limited: false };
    expect(advise(at({ price: 30_000, rivals: [rival(100_000)] }))).toMatchObject(out);
    expect(advise(at({ price: 60_000, rivals: [rival(100_000, { prev: 65_000, changed_at: ago(2) })] }))).toMatchObject(out);
    // Raqobatchi zarar chegarasidan arzon bo'lsa, unga ergashilmaydi, lekin zararsiz narx aytiladi.
    expect(advise(at({ price: 60_000, rivals: [rival(50_000, { prev: 100_000, changed_at: ago(2) })] }))).toEqual({ kind: "below_floor", price: floor, rival: 50_000 });
  });
  it("foyda uch barobar va undan ko'p kamaysa, tushirmaslikni aytadi va narxni nusxalashga bermaydi", () => {
    const a = advise(at({ rivals: [rival(80_000)] }));
    const left = (price: number) => breakdown(inputs, price).profit;
    expect(a).toEqual({ kind: "far", price: 79_200, rival: 80_000, now: left(100_000), profit: left(79_200), times10: Math.ceil((left(100_000) * 10) / left(79_200)) });
    expect(advisedPrice(a)).toBeNull();
    // Raqobatchiga teng qoidasida ham, arzonroq qoidasida ham bir xil chegara.
    expect(advise(at({ rule: "same", rivals: [rival(79_000)] })).kind).toBe("far");
  });
  it("eskirgan va sotuvda yo'q raqobatchiga qaramaydi", () => {
    expect(advise(at({ rivals: [rival(80_000, { seen_at: ago(73) })] }))).toEqual({ kind: "no_rival", stale: true });
    expect(advise(at({ rivals: [rival(80_000, { in_stock: false })] }))).toEqual({ kind: "no_rival", stale: false });
    expect(advise(at({ rivals: [rival(80_000, { in_stock: false }), rival(98_000)] }))).toMatchObject({ rival: 98_000 });
  });
  it("tannarx yo'q bo'lsa narx aytilmaydi", () => expect(advise(at({ inputs: null, rivals: [rival(90_000)] }))).toEqual({ kind: "no_data" }));
  it("tasodifiy holatlarda ham: eng past narxdan past emas, kunlik chegaradan tashqarida emas, 100 ga karrali", () => {
    const money = fc.integer({ min: 1_000, max: 400_000 });
    fc.assert(fc.property(money, money, fc.array(money, { maxLength: 5 }), fc.constantFrom(...RULES), fc.integer({ min: 0, max: 6 }), (price, dayStart, prices, rule, movesToday) => {
      const a = advise(at({ price, dayStart, rule, movesToday, rivals: prices.map((p) => rival(p)) }));
      const p = advisedPrice(a) ?? (a.kind === "wait" ? a.price : null);
      if (p === null) return;
      expect(p).toBeGreaterThanOrEqual(floor);
      expect(p % 100).toBe(0);
      expect(breakdown(inputs, p).profit).toBeGreaterThanOrEqual(0);
      if (p !== floor) expect(Math.abs(p - dayStart) * 10_000).toBeLessThanOrEqual(dayStart * DAY_LIMIT);
    }), { numRuns: 3_000 });
  });
});

describe("sotuv tahlili", () => {
  const span = (from: number, n: number, price: number | null, sold: number | null, inStock = true): Day[] =>
    Array.from({ length: n }, (_, i) => ({ day: `2026-11-${String(from + i).padStart(2, "0")}`, price, sold, inStock }));
  it("ikki narxdan kuniga ko'proq pul qoldirganini topadi", () => {
    const r = bestPrice(inputs, [...span(1, 8, 100_000, 2), ...span(10, 8, 80_000, 3)], 80_000);
    expect(r).toMatchObject({ kind: "best", best: { price: 100_000, days: 8, sold: 16 }, current: { price: 80_000 } });
  });
  it("farq sezilmas bo'lsa, hozirgi narx eng yuqorida tursa ham uni yaxshiroq demaydi", () => {
    const left = (price: number, n: number) => breakdown(inputs, price).profit * n;
    const days = [...span(1, 8, 100_000, 2), ...span(10, 8, 80_000, 3)];
    expect(Math.abs(left(100_000, 2) - left(80_000, 3))).toBeGreaterThan(left(100_000, 2) * 0.05);
    for (const now of [100_000, 80_000]) expect(bestPrice(inputs, days, now)).toMatchObject({ same: false });
    const near = [...span(1, 8, 100_000, 2), ...span(10, 8, 100_500, 2)];
    for (const now of [100_000, 100_500]) expect(bestPrice(inputs, near, now)).toMatchObject({ same: true });
    expect(bestPrice(inputs, near, 70_000)).toMatchObject({ same: false, current: null });
  });
  it("bitta narx, kam kun yoki kam sotuvda xulosa chiqarmaydi", () => {
    expect(bestPrice(inputs, span(1, 20, 100_000, 5), 100_000).kind).toBe("few");
    expect(bestPrice(inputs, [...span(1, 8, 100_000, 5), ...span(10, 6, 80_000, 5)], 100_000).kind).toBe("few");
    expect(bestPrice(inputs, [...span(1, 8, 100_000, 1), ...span(10, 8, 80_000, 1)], 100_000).kind).toBe("few");
  });
  it("omborda tovar bo'lmagan kun va o'qilmagan kun o'rtachani tushirmaydi", () => {
    const days = [...span(1, 7, 100_000, 3), ...span(8, 5, 100_000, 0, false), ...span(13, 3, 100_000, null), ...span(16, 7, 80_000, 3)];
    const r = bestPrice(inputs, days, 100_000);
    expect(r.levels.find((l) => l.price === 100_000)).toMatchObject({ days: 7, sold: 21 });
  });
  it("o'zgarishdan oldin va keyingi kunlarni solishtiradi, o'zgargan kun kirmaydi", () => {
    const days = [...span(1, 7, 100_000, 2), ...span(8, 1, null, 9), ...span(9, 5, 90_000, 3)];
    expect(effectOf(inputs, days, { day: "2026-11-08", was: 100_000, price: 90_000 })).toMatchObject({ daysBefore: 7, daysAfter: 5, before10: 20, after10: 30 });
    // Ikki tomonda jami 10 tadan kam sotilsa, farq tasodif bo'lishi mumkin.
    expect(effectOf(inputs, [...span(1, 7, 100_000, 0), ...span(8, 1, null, 9), ...span(9, 5, 90_000, 1)], { day: "2026-11-08", was: 100_000, price: 90_000 })).toBeNull();
    expect(effectOf(inputs, days.slice(0, 10), { day: "2026-11-08", was: 100_000, price: 90_000 })).toBeNull();
  });
});
