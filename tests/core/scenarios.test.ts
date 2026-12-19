import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { breakdown, floorPrice, type CostInputs } from "@/core/calc";
import { checkOldPrice, guessDiscountStart, type DayPrice } from "@/core/oldPrice";
import { summarize } from "@/core/portfolio";
import { comparePrices, discountedPrice, floorRange, maxDiscount, suggest, verdictOf } from "@/core/scenarios";

const dress: CostInputs = {
  cost: 50_000, commission: 2_550, logistics: 6_000, ads: 500, tax: 100, returns: 0, returnCost: 0,
  unsellable: 0, payoutFee: 0, other: 0, capitalMonthly: 0, capitalDays: 0,
};

describe("chegirma va aksiya", () => {
  it("10% chegirmada qancha qolishi va necha barobar ko'p sotish kerakligi", () => {
    const c = comparePrices(dress, 115_500, discountedPrice(115_500, 1_000));
    expect(c.after.price).toBe(103_900);
    expect(c.salesTimes10).toBe(16);
    expect(c.verdict).toBe("ok");
  });
  it("zararga tushadigan aksiyada savdo soni aytilmaydi", () => {
    const c = comparePrices(dress, 115_500, 78_000);
    expect(c.verdict).toBe("loss");
    expect(c.salesTimes10).toBeNull();
  });
  it("ruxsat etilgan eng katta chegirma zarar qilmaydi, yana 1 foiz esa qiladi", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1_000, max: 3_000_000 }), fc.integer({ min: 0, max: 400 }), (cost, over) => {
        const i = { ...dress, cost };
        const f = floorPrice(i);
        if (!f.ok) return;
        const p = f.price + over * 1_000;
        const d = maxDiscount(i, p)!;
        expect(breakdown(i, discountedPrice(p, d)).profit).toBeGreaterThanOrEqual(0);
        expect(discountedPrice(p, d + 100)).toBeLessThan(f.price);
      }),
    );
  });
  it("hozirgi narx zararli bo'lsa, chegirma haqida gap yo'q", () => {
    expect(maxDiscount(dress, 60_000)).toBeNull();
  });
  it("5% dan past foyda e'tibor talab qiladi", () => {
    expect(verdictOf({ profit: 10, margin: 499 })).toBe("attention");
    expect(verdictOf({ profit: 10, margin: 500 })).toBe("ok");
    expect(verdictOf({ profit: -1, margin: -1 })).toBe("loss");
  });
  it("20% foyda mumkin bo'lmasa, pastroq ulush taklif qilinadi", () => {
    expect(suggest({ ...dress, commission: 3_500, ads: 4_500 })).toMatchObject({ margin: 1_500, reduced: true });
    expect(suggest({ ...dress, commission: 3_500, ads: 6_500 })).toBeNull();
  });
  it("taxminlar oralig'i asosiy javobni o'z ichiga oladi", () => {
    const r = floorRange(dress, [{ key: "ads", low: { ads: 0 }, high: { ads: 1_000 } }])!;
    const f = floorPrice(dress);
    expect(f.ok && r.low <= f.price && f.price <= r.high).toBe(true);
  });
});

describe("eski narx: oxirgi 30 kundagi eng past narx", () => {
  const days = (n: number, low: number, end = "2026-12-10"): DayPrice[] =>
    Array.from({ length: n }, (_, k) => {
      const d = new Date(`${end}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - k);
      return { day: d.toISOString().slice(0, 10), low };
    });

  it("30 kun ichida bir kun arzon bo'lgan bo'lsa ham, o'sha narx hisobga olinadi", () => {
    const h = days(30, 119_000);
    h[7] = { day: h[7]!.day, low: 99_000 };
    expect(checkOldPrice(h, 89_000, 119_000, "2026-12-11")).toMatchObject({ status: "too_high", lowest: 99_000 });
    expect(checkOldPrice(h, 89_000, 99_000, "2026-12-11")).toMatchObject({ status: "fits", daysSeen: 30 });
  });
  it("30 kunlik ma'lumot to'lmagan bo'lsa, 'mos' deb tasdiqlamaydi", () => {
    expect(checkOldPrice(days(12, 119_000), 89_000, 119_000, "2026-12-11")).toMatchObject({ status: "fits_so_far", daysSeen: 12 });
  });
  it("chegirma kunidagi va 30 kundan eski narxlar hisobga kirmaydi", () => {
    const h = [...days(30, 119_000), { day: "2026-12-11", low: 50_000 }, { day: "2026-10-01", low: 40_000 }];
    expect(checkOldPrice(h, 89_000, 119_000, "2026-12-11").status).toBe("fits");
  });
  it("chegirma boshlanishi ko'rilmagan bo'lsa, ayblamaydi", () => {
    const h = days(20, 89_000);
    expect(guessDiscountStart(h, 89_000)).toBeNull();
    expect(checkOldPrice(h, 89_000, 119_000, null)).toMatchObject({ status: "start_unknown" });
  });
  it("narx tushgan kunni tarixdan topadi", () => {
    const h = [...days(3, 89_000, "2026-12-13"), ...days(30, 119_000)];
    expect(guessDiscountStart(h, 89_000)).toBe("2026-12-11");
  });
  it("eski narx ko'rsatilmagan yoki tarix yo'q holatlar", () => {
    expect(checkOldPrice([], 89_000, null, "2026-12-11").status).toBe("not_shown");
    expect(checkOldPrice([], 89_000, 119_000, "2026-12-11").status).toBe("no_history");
  });
});

describe("hamma tovar birga", () => {
  it("zarar tepada, ma'lumoti yo'q tovar alohida sanaladi", () => {
    const s = summarize([
      { id: "a", price: 120_000, inputs: dress, sold30: 10 },
      { id: "b", price: 70_000, inputs: dress, sold30: 4 },
      { id: "c", price: 90_000, inputs: null, sold30: 3 },
    ]);
    expect(s.items.map((x) => x.state)).toEqual(["loss", "unknown", "ok"]);
    expect(s.counts).toEqual({ loss: 1, attention: 0, unknown: 1, ok: 1 });
    expect(s.coveredItems).toBe(2);
    expect(s.left30).toBe(breakdown(dress, 120_000).profit * 10 + breakdown(dress, 70_000).profit * 4);
  });
  it("savdo soni noma'lum bo'lsa, jami pul aytilmaydi", () => {
    expect(summarize([{ id: "a", price: 120_000, inputs: dress, sold30: null }]).left30).toBeNull();
  });
});
