import { describe, expect, it } from "vitest";
import { effort } from "@/core/effort";
import { gapOf, inFilter, groupGap } from "@/core/portfolio";
import type { PriceDay } from "@/db/repo";
import { briefs } from "@/analysis";
import { SNAPSHOT } from "@/market";
import { RATES } from "@/market/cbu";
import { shopView } from "@/server/overview";
import { testContext, testPage, testShop } from "../fixtures/shop";
import { FOE_DAYS, foesOf } from "@/server/foes";
import { fill, ticks } from "@/core/axis";

const now = new Date("2026-12-19T09:00:00Z");
const shop = testShop(now);
const page = testPage("uz", now);
const foes = (s: Partial<typeof shop> = {}, at = now) => { const x = { ...shop, ...s }; return foesOf(x.products, x.rivals, x.history, x.rivalDays, at); };

describe("umumiy ko'rinish", () => {
  it("paneldagi har son o'sha nomli saralashdagi tovarlar soniga teng", () => {
    for (const f of ["dear", "raise", "loss", "bare"] as const) expect(page.overview[f]).toBe(page.groups.filter((g) => inFilter(g, f)).length);
    for (const f of ["loss", "attention", "unknown", "ok"] as const) expect(page.counts[f], f).toBe(page.groups.filter((g) => inFilter(g, f)).length);
  });
  it("birinchi gap eng ko'p pul turgan masala haqida, zarar summasi qo'lda sanalganga teng", () => {
    const { worth, lead } = page.overview;
    const lost = page.groups.flatMap((g) => g.items).reduce((s, i) => s - Math.min(0, i.profit ?? 0) * (i.sold30 ?? 0), 0);
    expect(worth.loss!.high).toBe(Math.round(lost / 1_000) * 1_000);
    expect(worth[lead!]!.high).toBe(Math.max(...Object.values(worth).map((w) => w?.high ?? 0)));
    expect(page.overview.rivals.seen).toBe(shop.rivals.map((r) => r.seen_at).sort().at(-1));
  });
  it("bosh sahifadagi ko'tarish summasi tahlildagi o'sha savolning summasiga teng", () => {
    expect(page.overview.worth.raise).toEqual(briefs(testContext("uz", SNAPSHOT, RATES, {}, now)).find((b) => b.id === "orin")!.impact);
  });
  it("narx tushirilsa necha barobar ko'p sotish kerakligi yuqoriga yaxlitlanadi", () => {
    expect(effort({ profit: 77_242, gain: 40_140 })).toBe(2);
    expect(effort({ profit: 110, gain: 100 })).toBe(1.1);
    expect([effort({ profit: 50, gain: null }), effort({ profit: -50, gain: 10 }), effort({ profit: 50, gain: 0 })]).toEqual([null, null, 99]);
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

describe("asosiy grafik", () => {
  it("har kunning savdosi shu kungi sotuv bilan teng, kunlar tartibda va takrorsiz", () => {
    const { series } = page;
    expect(series.map((d) => d.day)).toEqual([...new Set(series.map((d) => d.day))].sort());
    for (const d of series) {
      const own = shop.sales.filter((s) => s.day === d.day && shop.products.some((p) => p.id === s.product_id && p.marketplace === "uzum"));
      expect(d.sold, d.day).toBe(own.reduce((n, s) => n + s.sold, 0));
    }
  });
  it("kartadagi 30 kunlik sotuv chizmadagi bilan bir xil, taxminiy tushum faqat kunlik sotuvi yo'q do'konda", () => {
    const only = shop.products.filter((p) => p.marketplace === "uzum" && !p.by_hand);
    const daily = shopView({ ...shop, products: only, sales: shop.sales.filter((s) => only.some((p) => p.id === s.product_id)) }, now);
    expect(daily.overview).toMatchObject({ sold30: daily.series.slice(-30).reduce((s, d) => s + d.sold, 0), income30: null });
    expect(page.overview.income30).toBeGreaterThan(0);
  });
  it("tannarx yozilmagan do'konda foyda o'rniga eng ko'p sotilgani chiqadi, foydaga kirmagani sanaladi", () => {
    const bare = shopView({ ...shop, products: shop.products.map((p) => ({ ...p, cost: null })) }, now);
    expect([page.bare, bare.bare]).toEqual([false, true]);
    expect(bare.tops.map((x) => x.sold)).toEqual([...bare.tops.map((x) => x.sold)].sort((a, b) => b - a));
    const sold = bare.groups.map((g) => g.items.reduce((s, i) => s + (i.sold30 ?? 0), 0));
    expect(bare.tops[0]!.sold).toBe(Math.max(...sold));
    expect(sold).toEqual([...sold].sort((a, b) => b - a));
    for (const d of bare.series) expect(d.missed, d.day).toBe(d.sold);
    expect(page.series.reduce((s, d) => s + d.missed, 0)).toBeLessThan(page.series.reduce((s, d) => s + d.sold, 0) / 2);
  });
  it("eng foydali tovarlar kamayish tartibida, ulushi 100 foizdan oshmaydi", () => {
    const { tops } = page;
    expect(tops.length).toBeGreaterThan(0);
    expect(tops.map((x) => x.kept)).toEqual(tops.map((x) => x.kept).sort((a, b) => b - a));
    expect(tops.reduce((s, x) => s + x.share, 0)).toBeLessThanOrEqual(100 + tops.length);
  });
  it("kam sotiladigan tovarda yo'nalish chizilmaydi, borida yig'indi 30 kunlik sotuvga teng", () => {
    const last = new Set(page.series.slice(-30).map((d) => d.day));
    for (const g of page.groups) {
      const ids = new Set(g.items.map((i) => i.id));
      const n = shop.sales.filter((s) => ids.has(s.product_id) && last.has(s.day)).reduce((a, s) => a + s.sold, 0);
      if (g.trend) expect(g.trend.reduce((a, b) => a + b, 0), g.title).toBe(n);
      else expect(n, g.title).toBeLessThan(10);
    }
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
    expect(foes({ rivals: [] })).toEqual({ foes: [], watched: 0, down: 0, up: 0, gap: null, days: [], since: 30 });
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

it("turlari bor tovar o'xshashi bilan eng arzon turi bo'yicha solishtiriladi", () => {
  const packs = [35_000, 45_000, 75_000].map((price) => ({ price, low: null }));
  expect(groupGap(packs, 18_000)).toBe(9_440);
  expect(groupGap([...packs, { price: 50_000, low: 40_000 }], 18_000)).toBe(2_500);
  expect(groupGap(packs, null)).toBeNull();
});
