import { describe, expect, it } from "vitest";
import { gapOf, inFilter } from "@/core/portfolio";
import type { PriceDay } from "@/db/repo";
import { demoShop } from "@/demo";
import { demoPage } from "@/demo/pages";
import { FOE_DAYS, foesOf } from "@/server/foes";
import { fill, ticks } from "@/ui/race";

const now = new Date("2026-12-19T09:00:00Z");
const shop = demoShop(now);
const page = demoPage("uz", now);
const foes = (s: Partial<typeof shop> = {}, at = now) => { const x = { ...shop, ...s }; return foesOf(x.products, x.rivals, x.history, x.rivalDays, at); };

describe("umumiy ko'rinish", () => {
  it("paneldagi har son o'sha nomli saralashdagi tovarlar soniga teng", () => {
    for (const f of ["dear", "raise", "loss", "bare"] as const) expect(page.overview[f]).toBe(page.groups.filter((g) => inFilter(g, f)).length);
    for (const f of ["loss", "attention", "unknown", "ok"] as const) expect(page.counts[f], f).toBe(page.groups.filter((g) => inFilter(g, f)).length);
  });
  it("eng qimmat turgan tovar birinchi, tavsiya zarar chegarasidan past tushmaydi", () => {
    const gaps = page.overview.places.map((p) => p.price / p.low);
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
    for (const p of page.overview.places) if (p.to !== null && p.floor !== null) expect(p.to).toBeGreaterThanOrEqual(p.floor);
  });
  it("yangiliklar 14 kundan eski emas, yangisi oldinda, ikki marta yozilmaydi", () => {
    const { moves } = page.overview;
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) expect(now.getTime() - Date.parse(m.at)).toBeLessThanOrEqual(14 * 86_400_000);
    expect(moves.map((m) => m.at)).toEqual(moves.map((m) => m.at).sort().reverse());
  });
});

describe("raqobatchi do'konlar", () => {
  it("kunlik chizmaning oxirgi kuni paneldagi songa teng, 30 kundan oshmaydi", () => {
    const v = foes();
    expect(v.days).toHaveLength(FOE_DAYS);
    expect(v.days.at(-1)).toMatchObject({ day: "2026-12-19", dear: page.overview.dear });
    for (const d of v.days) expect(d.dear).toBeLessThanOrEqual(d.of);
  });
  it("do'konlar bo'yicha yig'indi umumiysiga teng", () => {
    const v = foes();
    expect(v.foes.reduce((s, f) => s + f.down, 0)).toBe(v.down);
    expect(v.foes.reduce((s, f) => s + f.up, 0)).toBe(v.up);
    expect(v.watched).toBe(shop.rivals.length);
  });
  it("bitta do'kon: tushirish, ko'tarish va farq qo'lda sanalgandek chiqadi", () => {
    const rows = (...p: [string, number][]): PriceDay[] => p.map(([day, last]) => ({ day, low: last, high: last, last }));
    const r = { ...shop.rivals[0]!, seller: "Sinov", price: 90_000, seen_at: now.toISOString() };
    const p = { ...shop.products.find((x) => x.id === r.product_id)!, price: 100_000 };
    const v = foesOf([p], [r], () => rows(["2026-12-15", 100_000]), () => rows(["2026-12-15", 110_000], ["2026-12-16", 95_000], ["2026-12-18", 97_000], ["2026-12-19", 90_000]), now);
    expect(v.foes).toMatchObject([{ name: "Sinov", goods: 1, cheaper: 1, gap: gapOf(100_000, 90_000), down: 2, up: 1 }]);
    expect(v.days.map((d) => d.dear)).toEqual([0, 1, 1, 1, 1]);
    expect(v.gap).toBe(gapOf(100_000, 90_000));
  });
  it("raqobatchi bo'lmasa yoki narxi eskirsa, farq o'ylab topilmaydi", () => {
    expect(foes({ rivals: [] })).toEqual({ foes: [], watched: 0, down: 0, up: 0, gap: null, days: [] });
    const old = foes({}, new Date(now.getTime() + 60 * 86_400_000));
    expect(old.gap).toBeNull();
    expect(old.foes.every((f) => f.gap === null && f.cheaper === 0)).toBe(true);
  });
});

describe("narx tarixi chizmasi", () => {
  it("bo'sh kun oldingi narx bilan to'ladi, birinchi yozuvdan oldin narx yo'q", () => {
    expect(fill(["1", "2", "3", "4"], [{ day: "2", last: 50 }], 60)).toEqual([null, 50, 50, 60]);
  });
  it("o'q belgilari oraliq ichida va o'sib boradi", () => {
    for (const [a, b] of [[29_000, 31_000], [104_000, 139_000], [500, 900_000]] as const) {
      const list = ticks(a, b);
      expect(list.length).toBeGreaterThan(0);
      expect(list).toEqual([...new Set(list)].sort((x, y) => x - y));
      for (const x of list) { expect(x).toBeGreaterThanOrEqual(a); expect(x).toBeLessThanOrEqual(b); }
    }
  });
});
