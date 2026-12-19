import { describe, expect, it } from "vitest";
import { translator } from "@/i18n";
import { searchLatin, softenMonths, toCyrillic } from "@/i18n/script";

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
    ["Sotsangiz, koʻrsatsa, qaytsa, sotsam", "Сотсангиз, кўрсатса, қайтса, сотсам"],
    ["Aksiyada, aksiyangiz", "Акцияда, акциянгиз"],
    ["Uzumning Telegramda Narxladan", "Uzumнинг Telegramда Narxlaдан"],
    ["Narxlarni Narxla hisoblaydi. Narxlar", "Нархларни Narxla ҳисоблайди. Нархлар"],
    ["Kompyuterda", "Компьютерда"],
    ["SHOSHILINCH", "ШОШИЛИНЧ"],
    ["bugun https://seller.uzum.uz ga", "бугун https://seller.uzum.uz га"],
  ])("%s -> %s", (a, b) => expect(toCyrillic(a)).toBe(b));
});

it("qidiruv yozuvga qaramaydi", () => {
  expect(searchLatin("Кўйлак")).toBe("koylak");
  expect(searchLatin("Ko‘ylak")).toBe("koylak");
  expect(searchLatin("koʻylak")).toBe("koylak");
});

it("oy nomi qo'shimcha oldida yumshoqlik belgisini tashlaydi", () => {
  expect(softenMonths("19 октябрьдан, 3 декабрьгача, 1 апрельда, июльга")).toBe("19 октябрдан, 3 декабргача, 1 апрелда, июлга");
  expect(softenMonths("19 октябрь")).toBe("19 октябрь");
  expect(translator("uzc")("calc.what")).toMatch(/[а-я]/);
});
