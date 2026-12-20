import { expect, it } from "vitest";
import { openMarket, saveOffer } from "@/collect/store";
import { quoteFor } from "@/server/ready";

const AT = new Date("2026-12-20T09:00:00Z");
function shelf(list: [title: string, price: number, source?: string][]) {
  const db = openMarket(":memory:");
  list.forEach(([title, price, source = "olcha"], i) => saveOffer(db, source, `https://${source}.uz/${i}`, { title, brand: null, code: null, category: null, price, old: null, inStock: true, method: "jsonld" }, AT, { tag: null, changed: null }));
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
