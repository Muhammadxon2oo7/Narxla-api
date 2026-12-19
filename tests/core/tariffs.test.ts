import { describe, expect, it } from "vitest";
import { categories, category, litresOf, logisticsFee, payoutFees, taxRate, versionFor } from "@/tariffs";
import { PINS, POPULAR } from "@/tariffs/popular";
import { searchCategories } from "@/tariffs/search";

describe("rasmiy tariflar", () => {
  it("jadval to'liq va stavkalar 1% dan 35% gacha", () => {
    const list = categories();
    expect(list).toHaveLength(5_186);
    const rates = list.flatMap((c) => Object.values(c.rates)).filter((r) => r !== null);
    expect(Math.min(...rates)).toBe(100);
    expect(Math.max(...rates)).toBe(3_500);
  });
  it("yopiq sxema nol emas, null", () => {
    expect(category(17618)!.rates).toEqual({ fbo: null, fbs: null, dbs: 1_500 });
  });
  it.each([[1, 5_250], [2, 5_500], [4, 6_000], [10, 7_500], [57, 19_250], [180, 50_000], [500, 50_000]])(
    "%i litr uchun yetkazish %i so'm",
    (litres, fee) => expect(logisticsFee(litres)).toBe(fee),
  );
  it("o'lchami kiritilmagan tovar uchun eng yuqori haq", () => expect(logisticsFee(null)).toBe(50_000));
  it("hajm litrga yuqoriga yaxlitlanadi", () => {
    expect(litresOf(30, 20, 10)).toBe(6);
    expect(litresOf(30, 20, 11)).toBe(7);
    expect(litresOf(5, 5, 5)).toBe(1);
  });
  it("soliq va yechish to'lovi", () => {
    expect([taxRate("yatt"), taxRate("self"), taxRate("company"), taxRate("unknown")]).toEqual([100, 100, 400, 400]);
    expect(payoutFees().map((p) => p.fee)).toEqual([0, 100, 150, 250]);
  });
  it("har sana o'z tarif versiyasini oladi", () => {
    const v = (effectiveFrom: string) => ({ effectiveFrom, checkedOn: "", source: "" });
    const list = [v("2026-01-01"), v("2026-06-01"), v("2027-01-01")];
    expect(versionFor(list, "2026-05-31").effectiveFrom).toBe("2026-01-01");
    expect(versionFor(list, "2026-06-01").effectiveFrom).toBe("2026-06-01");
    expect(versionFor(list, "2025-01-01").effectiveFrom).toBe("2026-01-01");
  });
});

describe("toifa qidiruvi", () => {
  const top = (q: string) => searchCategories(q, 1)[0]?.path.at(-1);
  it.each([
    ["Ayollar ko'ylagi", "Домашние платья и туники"],
    ["аёллар кўйлаги", "Домашние платья и туники"],
    ["erkaklar futbolkasi", "Футболки с коротким рукавом"],
    ["bolalar shapkasi", "Шапки"],
    ["termos 1 l", "Термосы"],
    ["oshxona sochig'i", "Полотенца кухонные"],
    ["telefon chexoli", "Чехлы"],
    ["чехол для телефона", "Чехлы"],
    ["quloqchin", "Беспроводные наушники"],
    ["iphone 17", "Смартфоны Apple iPhone (iOS)"],
    ["samsung telefon", "Смартфоны Android"],
    ["o'yinchoq mashina", "Игрушечный транспорт"],
    ["choynak", "Чайники"],
    ["tish cho'tkasi", "Зубные щетки"],
    ["ko'rpa", "Одеяла"],
    ["atir", "Парфюмерная вода"],
    ["krosovka", "Кроссовки"],
  ])("%s -> %s", (q, expected) => expect(top(q)).toBe(expected));

  it("ma'nosiz yoki bo'sh so'rovga to'qib javob bermaydi", () => {
    for (const q of ["asdfgh", "", "   ", "!!!", "12"]) expect(searchCategories(q)).toEqual([]);
  });
  it("juda uzun so'rovda ham ishlaydi", () => expect(() => searchCategories("ko'ylak ".repeat(5_000))).not.toThrow());
  it("biriktirilgan toifalar jadvalda bor", () => {
    for (const id of [...POPULAR.map((p) => p.id), ...PINS.flatMap((p) => p[1])]) expect(category(id), String(id)).not.toBeNull();
  });
});
