import { describe, expect, it } from "vitest";
import { FEATURES, includes, monthly, planFor, PLANS, yearly } from "@/core/plans";

describe("paketlar", () => {
  it("qimmatrog'i doim ko'proq beradi", () => {
    for (const [i, p] of PLANS.entries()) {
      if (i === 0) continue;
      const below = PLANS[i - 1]!;
      expect(p.price).toBeGreaterThan(below.price);
      expect(p.goods).toBeGreaterThan(below.goods);
      expect(FEATURES.some((f) => f.from === p.id)).toBe(true);
      for (const f of FEATURES) if (includes(below.id, f.from)) expect(includes(p.id, f.from)).toBe(true);
    }
  });
  it("yillik to'lovda ikki oy bepul, oyiga ko'rsatilgani haqiqiysidan oshmaydi", () => {
    expect(yearly(249_000)).toBe(2_490_000);
    expect(monthly(249_000, false)).toBe(249_000);
    expect(monthly(249_000, true)).toBe(207_500);
    for (const p of PLANS) expect(monthly(p.price, true) * 12).toBeLessThanOrEqual(yearly(p.price));
  });
  it("hozirgi ishga yetadigan eng arzonini aytadi", () => {
    const use = { goods: 3, shops: 1, key: false };
    expect(planFor(use)).toBe("free");
    expect(planFor({ ...use, goods: 5 })).toBe("free");
    expect(planFor({ ...use, goods: 6 })).toBe("start");
    expect(planFor({ ...use, key: true })).toBe("pro");
    expect(planFor({ ...use, shops: 2 })).toBe("biznes");
    expect(planFor({ ...use, goods: 90_000 })).toBe("biznes");
  });
});
