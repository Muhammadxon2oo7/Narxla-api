import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { looksLikeKey, parseAmount, splitProduct } from "@/bot/amount";

describe("summa yozilishi", () => {
  it.each([
    ["50 000", 50_000], ["50000", 50_000], ["50.000", 50_000], ["50,000 so'm", 50_000], ["58 000 so\u02BBm", 58_000], ["58ming", 58_000], ["58 ming so'm", 58_000],
    ["58 минг", 58_000], ["58 тыс", 58_000], ["58 тысяч сум", 58_000], ["58k", 58_000], ["1,5 mln", 1_500_000], ["1.25 млн", 1_250_000], ["1 250 000", 1_250_000], ["7,5 ming", 7_500],
  ])("%s", (text, som) => expect(parseAmount(text)).toEqual({ som, unclear: false }));
  it.each(["50", "999"])("%s: ming aytilmagan, so'raymiz", (t) => expect(parseAmount(t)!.unclear).toBe(true));
  it.each(["", "ellik", "0", "-5000", "58.5", "5 00 0", "9999999999", "termos 58000", "5.0000 mln"])("tushunarsiz: %s", (t) => expect(parseAmount(t)).toBeNull());
  it("har butun son o'ziga teng o'qiladi", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 999_999_000 }), (n) => {
      expect(parseAmount(String(n))!.som).toBe(n);
      expect(parseAmount(n.toLocaleString("ru-RU"))!.som).toBe(n);
    }));
  });
  it("hech qaysi matn yiqitmaydi", () => fc.assert(fc.property(fc.string(), (s) => void [parseAmount(s), splitProduct(s), looksLikeKey(s)])));
});

describe("bitta xabarda tovar va summa", () => {
  it.each([
    ["termos 58 000", "termos", 58_000], ["ayollar ko'ylagi 50ming", "ayollar ko'ylagi", 50_000], ["термос: 58 тысяч сум", "термос", 58_000],
  ])("%s", (text, name, som) => expect(splitProduct(text)).toEqual({ name, amount: { som, unclear: false } }));
  it.each(["termos 1 litr", "choyshab 2 kishilik", "termos", "iphone 15"])("%s: faqat nom", (t) => expect(splitProduct(t)).toEqual({ name: t, amount: null }));
});

describe("kalitga o'xshash matn", () => {
  it("ushlaydi", () => {
    expect(looksLikeKey("a1b2c3d4e5f6a7b8c9d0e1f2a3b4")).toBe(true);
    expect(looksLikeKey("  Zm9vYmFyMTIzNDU2Nzg5MDEyMzQ1Njc4OTA=  ")).toBe(true);
  });
  it("oddiy gap va havolaga tegmaydi", () => {
    for (const t of ["termos 58 000", "bolalar shapkasi qishki jun 17500", "https://uzum.uz/ru/product/termos-123456789", "998901234567"]) expect(looksLikeKey(t)).toBe(false);
  });
});
