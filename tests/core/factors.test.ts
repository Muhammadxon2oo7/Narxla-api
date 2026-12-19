import { describe, expect, it } from "vitest";
import { commonTitle, kindStems, kinship, promise } from "@/collect/peers";
import { compare, comparable, ENOUGH_PEERS, evidence, findings, middle, type Signs } from "@/core/factors";

const s = (v: Partial<Signs>): Signs => ({ price: 50_000, orders: 10, week: null, reviews: 5, rating: 47, photos: 8, kinds: 1, out: 0, ...v });

describe("o'xshash tovar", () => {
  const scarfs = "Аксессуары > Женские аксессуары > Платки и шарфы";
  const own = { title: "Женский модный шарф палантин для девушек, стильный мягкий платок на осень", category: scarfs };
  it("bo'limi bir xil va nomida tur so'zi bor: o'xshash, boshqa narsa yoki boshqa odam uchun: yo'q", () => {
    expect(kinship(own, { title: "Шарф палантин кашемировый Бирюзовый", category: scarfs })).toBeGreaterThan(50);
    expect(kinship(own, { title: "Шапка бини вязаная", category: scarfs })).toBe(0);
    expect(kinship(own, { title: "Шарф мужской шерстяной", category: scarfs })).toBe(0);
  });
  it("nima uchun ekani boshqa bo'lsa, so'zlari mos kelsa ham o'xshash emas", () => {
    const spray = { title: "Дезодорирующий спрей для обуви, средство против запаха пота", category: "Красота и уход > Личная гигиена" };
    expect(kinship(spray, { title: "Дезодорирующий спрей для собак против запаха", category: "Зоотовары > Гигиена" })).toBe(0);
    // Bir xil tovarni sotuvchilar boshqa bo'limga ham qo'yadi.
    expect(kinship(spray, { title: "Дезодорант-спрей для обуви", category: "Обувь > Уход за обувью" })).toBeGreaterThan(50);
    expect(kinship({ title: "Фильтр для кофе, 100 шт", category: "Техника > Приготовление кофе" }, { title: "Чашка кофейная", category: "Дом > Термокружки" })).toBe(0);
  });
  it("kim uchun ekani nomida yozilmagan bo'lsa, bo'limidan bilinadi", () => {
    const kids = { title: "Кроссовки на липучках", category: "Обувь > Обувь для мальчиков > Кроссовки и кеды" };
    expect(kinship(kids, { title: "Кроссовки на липучке", category: "Обувь > Обувь для девочек > Кроссовки и кеды" })).toBeGreaterThan(50);
    expect(kinship(kids, { title: "Кроссовки на липучке", category: "Обувь > Женская обувь > Кроссовки и кеды" })).toBe(0);
  });
  it("tur so'zi nomdan chiqadi: rangi, o'lchami va maqtovi olinmaydi", () => {
    expect(kindStems("Стильная женская сумка премиум качества, новинка, чёрная")).toEqual(["sumk"]);
    expect(commonTitle(["Шарф женский тёплый Синий", "Шарф женский тёплый Белый"])).toBe("Шарф женский тёплый");
    expect(commonTitle(["Фильтр для кофе"])).toBe("Фильтр для кофе");
  });
  it("sahifa ochilmasdan oldin manzilidan saralanadi", () => {
    const t = "Дезодорирующий спрей для обуви";
    expect(promise(t, "dezodorant dlya obuvi 111530")).toBeGreaterThan(promise(t, "sprej dezodorant rexona 92"));
    expect([promise(t, "sprej dlya volos 7"), promise(t, "kovrik dlya vannoj 8")]).toEqual([0, 0]);
  });
});

describe("sotuvga ta'sir qiladigan omillar", () => {
  const top = [300, 200, 100].map((orders) => s({ orders, price: 45_000, rating: 49, photos: 16, reviews: 60 }));
  const rest = [9, 8, 7, 6, 5, 4].map((orders) => s({ orders, price: 80_000, rating: 49, photos: 6, reviews: 5 }));
  it("ko'p sotilganlari bilan solishtiriladi, farqi bor omil birinchi aytiladi", () => {
    const f = findings(s({ price: 94_000, orders: 50, rating: 47, photos: 15, reviews: 33 }), [...rest, ...top]);
    expect(f).toMatchObject({ known: 9, leaders: 3, place: 4, topOrders: 200, first: "price" });
    const of = (id: string) => f.factors.find((x) => x.id === id);
    expect(of("price")).toMatchObject({ own: 94_000, top: 45_000, rest: 80_000, state: "behind", proven: true });
    // Reyting ikkala guruhda bir xil: farq bor, lekin dalil yo'q.
    expect(of("rating")).toMatchObject({ state: "behind", proven: false });
    expect(of("photos")).toMatchObject({ state: "even", proven: true });
  });
  it("oldinda bo'lsa kamchilik aytilmaydi, sharh soni hech qachon birinchi ish bo'lmaydi", () => {
    expect(findings(s({ price: 40_000, orders: 900, rating: 50, photos: 20, reviews: 1 }), [...top, ...rest])).toMatchObject({ place: 1, first: null });
  });
  it("kam o'xshash bilan xulosa yo'q, buyurtmasi noma'lumi sanalmaydi", () => {
    const f = findings(s({}), [...top, s({ orders: null })]);
    expect(top.length).toBeLessThan(ENOUGH_PEERS);
    expect(f).toMatchObject({ known: 3, leaders: 0, topOrders: null, factors: [], first: null });
    expect(findings(s({ orders: null }), [...top, ...rest]).place).toBeNull();
  });
  it("turlarining yarmi tugagan bo'lsa, avval shu aytiladi", () => {
    expect(findings(s({ price: 94_000, kinds: 4, out: 2 }), [...top, ...rest]).first).toBe("stock");
    expect(findings(s({ price: 94_000, kinds: 10, out: 1 }), [...top, ...rest]).first).toBe("price");
  });
  it("narxi uch baravardan ko'p farq qilgani solishtirilmaydi", () => {
    expect(comparable(s({ price: 30_000 }), [s({ price: 500 }), s({ price: 29_000 }), s({ price: 180_000 })])).toHaveLength(1);
    expect([middle([]), middle([3, 1, 2]), middle([1, 2])]).toEqual([null, 2, 1.5]);
  });
  it("hamma guruh bo'yicha dalil sanaladi", () => {
    const f = findings(s({}), [...top, ...rest]);
    expect(evidence([f, f]).find((e) => e.id === "price")).toEqual({ id: "price", groups: 2, proven: 2 });
    expect(evidence([f]).find((e) => e.id === "rating")).toEqual({ id: "rating", groups: 1, proven: 0 });
  });
  it("ikki sharhli 5,0 reyting hisobga olinmaydi", () => {
    const f = findings(s({ rating: 46, reviews: 100, orders: 1 }), [...top.map((x) => ({ ...x, rating: 50, reviews: 2 })), ...rest]);
    expect(f.factors.find((x) => x.id === "rating")).toBeUndefined();
  });
  it("o'zi ko'p sotilganlar qatorida bo'lsa, faqat tugagan turi aytiladi", () => {
    const own = s({ price: 94_000, orders: 200, photos: 2, reviews: 33, kinds: 4 });
    expect(findings(own, [...top, ...rest])).toMatchObject({ leads: true, first: null });
    expect(findings({ ...own, out: 2 }, [...top, ...rest]).first).toBe("stock");
  });
  it("ishlatilish joyi bir xil bo'lgani tovarni o'xshash qilmaydi, fasl so'zi ham", () => {
    const bath = "Дом > Ванная";
    expect(kinship({ title: "Женский халат для ванной и сауны", category: bath }, { title: "Полотенца для ванной и сауны", category: bath })).toBe(0);
    expect(kinship({ title: "Лёгкие женские мокасины, для весны, лета и осени", category: "Обувь" }, { title: "Последний день лета, Князева Анна", category: "Книги" })).toBe(0);
  });
  it("buyurtmasi yo'q tovarlardan xulosa chiqmaydi", () => {
    const none = Array.from({ length: 6 }, () => s({ orders: 0, reviews: null, rating: null }));
    expect(findings(s({}), none)).toMatchObject({ known: 6, leaders: 0, first: null });
    expect(findings(s({ orders: 0 }), [...top, ...none]).leaders).toBe(3);
  });
  it("bitta raqobatchi bilan: kim nimada ustun ekani aytiladi, farqi sezilmasa hech kim ustun emas", () => {
    const you = s({ price: 99_000, orders: 100, week: null, reviews: null, rating: 47, photos: 48, kinds: 13 });
    const them = s({ price: 84_900, orders: 300, week: 13, reviews: 78, rating: 48, photos: 16, kinds: 13 });
    const who = Object.fromEntries(compare(you, them).map((x) => [x.id, x.who]));
    expect(who).toEqual({ price: "them", orders: "them", week: "them", rating: null, reviews: "them", photos: "you", kinds: null });
    // O'qilgan sahifada yozilmagan sharh nol degani. O'qilmagan sahifada esa o'ylab topilmaydi.
    expect(compare(you, them).find((x) => x.id === "reviews")).toMatchObject({ you: 0, them: 78 });
    expect(compare(null, them).every((x) => x.you === null && x.who === null)).toBe(true);
    expect(compare(s({ week: null }), s({ week: null })).some((x) => x.id === "week")).toBe(false);
  });
});
