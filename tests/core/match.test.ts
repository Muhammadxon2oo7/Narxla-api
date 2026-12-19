import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { closeness, doubt, isFarPrice, spread, words } from "@/core/match";

describe("bir tovarmi", () => {
  it.each([
    ["iPhone 13 128GB", "smartfon apple iphone 13 128gb", null],
    ["iPhone 13 128GB", "smartfon apple iphone 14 128gb", "model"],
    ["Айфон 13", "iphone 13 pro max", "model"],
    ["iPhone 13 Pro", "iPhone13 Pro", null],
    ["Samsung Galaxy A15 128GB", "smartfon samsung galaxy a 25 128gb", "model"],
    ["Samsung Galaxy S24+", "samsung galaxy s24 plus", null],
    ["Samsung Galaxy A15 8GB 128GB", "samsung galaxy a15 8gb 256gb", "size"],
    ["iPhone 8 64GB", "smartfon apple iphone 7 64gb", "model"],
    ["Redmi Note 13", "xiaomi redmi note 12", "model"],
    ["iPhone 13", "chekhol dlya iphone 13", "accessory"],
    ["iPhone 13", "iphone 13 uchun gilof", "accessory"],
    ["iPhone 13 uchun chexol", "chekhol dlya iphone 13", null],
    ["iPhone 13 uchun chexol", "chekhol dlya iphone 15", "model"],
    ["Noutbuk HP", "sumka dlya noutbuka hp", "accessory"],
    ["Choy uchun termos", "termos dlya chaya", null],
    ["Termos", "termos dlya chaya polat", null],
    ["Termos 1 litr", "termos polat", null],
    ["Termos 1 litr", "termos 1000 ml polat", null],
    ["Termos 1 litr", "termos stalnoy 500 ml", "size"],
    ["Termos 1,5 litr", "termos 1 5 l", null],
    ["Termos 0,5 l", "termos 05 l", null],
    ["Tova 24 sm", "skovoroda tova 28 sm", "size"],
    ["Stakan 6 dona", "stakan nabor 12 sht", "size"],
    ["Blender", "mini blender portativnyy", null],
    ["Choynak", "raqobatchi", null],
    ["", "", null],
  ] as const)("%s / %s: %s", (own, rival, kind) => {
    expect(doubt(own, rival)).toBe(kind);
    expect(doubt(rival, own)).toBe(kind);
  });
  it("bir so'zning turli yozuvi bitta bo'ladi", () => {
    expect(words("Чехол чехол chexol chekhol")).toEqual(["chehol", "chehol", "chehol", "chehol"]);
    expect(words("Айфон 15 Про Макс")).toEqual(["iphone", "15", "pro", "max"]);
  });
  it("o'zi bilan solishtirilsa, hech qachon farq chiqmaydi", () => {
    const word = fc.constantFrom("iphone", "13", "pro", "chexol", "uchun", "dlya", "termos", "1,5", "l", "8", "gb", "128", "a", "Стакан", "sm", "+");
    fc.assert(fc.property(fc.oneof(fc.string(), fc.array(word, { maxLength: 9 }).map((w) => w.join(" "))), (s) => { expect(doubt(s, s)).toBeNull(); }));
  });
  it("yaqin nom oldinda, boshqa hajmi undan keyin", () => {
    const list = ["Choynak", "Termos 500 ml", "Termos 1 litr"];
    expect([...list].sort((a, b) => closeness(b, "termos polat 1 l") - closeness(a, "termos polat 1 l"))).toEqual(["Termos 1 litr", "Termos 500 ml", "Choynak"]);
  });
});

describe("narxlar", () => {
  it("juda uzoq narx", () => {
    expect([isFarPrice(119_000, 11_900), isFarPrice(119_000, 1_190_000), isFarPrice(119_000, 60_000), isFarPrice(0, 100)]).toEqual([true, true, false, false]);
  });
  it("o'rtasi va begona narx", () => {
    expect(spread([])).toBeNull();
    expect(spread([99_000, 115_000, 104_000])).toEqual({ low: 99_000, high: 115_000, middle: 104_000, used: [99_000, 104_000, 115_000], odd: [] });
    expect(spread([99_000, 104_000, 110_000, 115_000, 12_000])).toMatchObject({ low: 99_000, middle: 107_000, odd: [12_000] });
    expect(spread([99_000, 104_000, 110_000, 115_000, 1_100_000])).toMatchObject({ high: 115_000, odd: [1_100_000] });
    expect(spread([100_000, 100_000, 100_000, 100_000, 190_000])!.odd).toEqual([]);
  });
  it("har doim chegara ichida, hech bir narx yo'qolmaydi", () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 999_999_000 }), { minLength: 1, maxLength: 30 }), (list) => {
      const s = spread(list)!;
      expect(s.used.length + s.odd.length).toBe(list.length);
      expect(s.used.length).toBeGreaterThan(0);
      expect(s.low).toBeLessThanOrEqual(s.middle + 50);
      expect(s.high).toBeGreaterThanOrEqual(s.middle - 50);
    }));
  });
});
