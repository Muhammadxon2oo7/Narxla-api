import { describe, expect, it } from "vitest";
import { searchLatin, toCyrillic } from "@/i18n/script";

describe("lotindan kirillga", () => {
  it.each([
    ["Kamida 82 200 soʻmga soting", "Камида 82 200 сўмга сотинг"],
    ["Eng past narx", "Энг паст нарх"],
    ["Yetkazish va ombor", "Етказиш ва омбор"],
    ["Yoʻq, oʻzim yozaman", "Йўқ, ўзим ёзаман"],
    ["Gʻoya, togʻ", "Ғоя, тоғ"],
    ["maʼlumot", "маълумот"],
    ["Aksiyaga kirsam", "Акцияга кирсам"],
    ["komissiyasi", "комиссияси"],
    ["poyabzal qutisi", "поябзал қутиси"],
    ["Uzum Market kaliti", "Uzum Market калити"],
    ["{price} soʻm, {n} ta", "{price} сўм, {n} та"],
    ["dekabr", "декабрь"],
    ["chegirma", "чегирма"],
    ["SHOSHILINCH", "ШОШИЛИНЧ"],
    ["bugun https://seller.uzum.uz ga", "бугун https://seller.uzum.uz га"],
  ])("%s -> %s", (a, b) => expect(toCyrillic(a)).toBe(b));
});

it("qidiruv yozuvga qaramaydi", () => {
  expect(searchLatin("Кўйлак")).toBe("koylak");
  expect(searchLatin("Ko‘ylak")).toBe("koylak");
  expect(searchLatin("koʻylak")).toBe("koylak");
});
