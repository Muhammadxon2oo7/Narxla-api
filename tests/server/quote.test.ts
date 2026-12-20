import { expect, it } from "vitest";
import { openMarket, saveOffer } from "@/collect/store";
import { quoteFor } from "@/server/ready";

const AT = new Date("2026-12-20T09:00:00Z");
function shelf(list: [title: string, price: number, source?: string, category?: string][]) {
  const db = openMarket(":memory:");
  list.forEach(([title, price, source = "olcha", category], i) => saveOffer(db, source, `https://${source}.uz/${i}`, { title, brand: null, code: null, category: category ?? null, price, old: null, inStock: true, method: "jsonld" }, AT, { tag: null, changed: null }));
  return (q: string) => quoteFor(db, q, AT);
}

it("qidiruv: model yozilsa faqat shu model, og'zaki yozilishi va xotirasi aytilmagani ham topiladi", () => {
  const ask = shelf([["Смартфон Apple iPhone 16 128GB", 11_000_000], ["Смартфон Apple iPhone 16 256GB", 12_500_000, "alifshop"], ["iPhone 16 128GB Black", 11_400_000, "openshop"], ["Смартфон Apple iPhone 16 Pro 128GB", 16_000_000], ["Чехол для iPhone 16", 90_000], ["Беспроводная колонка JBL Go 4", 620_000], ["Колонка JBL Go 3", 400_000]]);
  for (const q of ["iPhone 16", "ayfon 16", "айфон 16"]) expect([ask(q).n, ask(q).price, ask(q).strict], q).toEqual([3, { low: 11_000_000, mid: 11_400_000, high: 12_500_000 }, true]);
  expect(ask("JBL Go 4").list.map((x) => x.price)).toEqual([620_000]);
  expect(ask("JBL Go 4").price).toBeNull();
  expect(ask("Samsung S25").n).toBe(0);
});
it("qidiruv: turi yozilsa o'rtasi va yarmi turgan oraliq, faqat brendi yozilsa narx aytilmaydi", () => {
  const ask = shelf([...[100, 120, 140, 160, 200].map((p): [string, number] => [`Электрический чайник Artel ${p} мл`, p * 1_000]), ["Пылесос Artel", 900_000], ["Электрический чайник Lux", 5_000_000]]);
  expect(ask("Elektr choynak")).toMatchObject({ n: 6, few: false, strict: false, price: { low: 120_000, mid: 150_000, high: 200_000 } });
  expect(ask("Artel")).toMatchObject({ vague: true, price: null });
  expect(ask("Lux elektr choynak")).toMatchObject({ n: 1, missing: null });
  expect(ask("Artel elektr choynak")).toMatchObject({ n: 5, missing: null });
  expect(ask("Tefal elektr choynak")).toMatchObject({ n: 6, missing: "Tefal" });
  expect(ask("qora elektr choynak")).toMatchObject({ n: 6, missing: null });
  expect(ask("Nike elektr choynak")).toMatchObject({ n: 6, missing: "Nike" });
  expect(ask("Yo'q narsa").n).toBe(0);
});
it("qidiruv: telefon modeli yozilsa g'ilofi, o'yinchog'i va kamera himoyasi narxga aralashmaydi", () => {
  const ask = shelf([
    ["Смартфон Samsung Galaxy A16 4/128GB", 2_085_000], ["Смартфон Samsung Galaxy A16 6/128GB Black", 2_300_000, "radius"], ["Samsung Galaxy A16 8/256GB", 2_970_000, "mediapark", "Смартфоны"], ["Смартфон Samsung Galaxy A17 4/128GB", 2_400_000],
    ["Смартфон Samsung Galaxy A16, современный дизайн", 69_300, "uzum", "Электроника > Смартфоны и телефоны > Аксессуары для смартфонов"], ["Защита Камеры Samsung A16 Со Стразами, 3 Штучки", 42_000], ["Samsung A06 A07 A16 A17 Зеленый A57", 29_780],
    ["Чехол для Samsung Galaxy A16", 30_000], ["Чехол Samsung Galaxy A16 силиконовый", 35_000], ["Чехол Samsung Galaxy A16 прозрачный", 25_000], ["Чехол Samsung Galaxy A16 черный", 27_000],
    ["Муляж телефона iPhone 16 Белый", 100_000, "uzum", "Детские товары > Игрушки и игры"], ["Смартфон Apple iPhone 16 128GB", 11_000_000], ["Смартфон iPhone 16 128GB Green (Б/У)", 6_000_000],
    ["IPAD 11 / iPAD 10 (2022) чехол", 250_000], ["Планшет Apple iPad 10.2 64GB", 4_000_000], ["Геймпад Sony DualSense PlayStation 5", 1_000_000], ["Геймпад Sony PlayStation 5 белый", 1_050_000], ["Игровая приставка Sony PlayStation 5 Slim", 7_300_000],
  ]);
  for (const q of ["Galaxy A16", "Samsung A16", "smartfon Samsung Galaxy A16", "telefon Samsung A16"]) expect(ask(q).price, q).toEqual({ low: 2_085_000, mid: 2_300_000, high: 2_970_000 });
  expect(ask("Galaxy A16 8/256GB").list.map((x) => x.price)).toEqual([2_970_000]);
  expect(ask("iPhone 16").list.map((x) => x.price)).toEqual([11_000_000]);
  expect(ask("iPad 10").n).toBe(0);
  expect(ask("PlayStation 5").list.map((x) => x.price)).toEqual([7_300_000]);
  expect(ask("chexol Galaxy A16")).toMatchObject({ n: 4, strict: false });
  expect(ask("smartfon")).toMatchObject({ n: 5, strict: false });
  expect(ask("telefon Samsung")).toMatchObject({ n: 4, strict: false, missing: null });
});
