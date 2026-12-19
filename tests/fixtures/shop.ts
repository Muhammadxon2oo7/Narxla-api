import { context, type Context } from "@/analysis";
import type { User } from "@/db/repo";
import { alertsOf, shopOf, type Seed } from "@/demo/build";
import { translator } from "@/i18n";
import type { MarketPack } from "@/market";
import type { Rates } from "@/market/cbu";
import { shopView } from "@/server/overview";

/** Sinovlar uchun o'ylab topilgan do'kon: har holatdan kamida bittasi bor. Saytda ko'rinmaydi. */
const SEEDS: Seed[] = [
  { title: "Ayollar ko'ylagi, uzun yengli", ru: "Женское платье с длинным рукавом", variant: "ko'k, M", variantRu: "синий, M", category: 14546, litres: 4, price: 79_000, cost: 50_000, sold: 34, stock: 41, path: [[59, 119_000], [24, 99_000], [9, 79_000]], pace: [0.5, 0.9, 1.4], group: 1,
    rivals: [{ seller: "Libos Uyi (namuna)", path: [[59, 109_000], [31, 95_000], [4, 89_000]], hours: 6 }, { seller: "Moda Savdo (namuna)", path: [[59, 104_000], [20, 94_000]], hours: 9 }, { seller: "Gulnoza Kiyim (namuna)", path: [[59, 112_000]], hours: 26 }] },
  { title: "Termos, po'lat, 1 litr", ru: "Термос стальной, 1 литр", variant: "kumushrang", variantRu: "серебристый", category: 11931, litres: 3, price: 109_000, cost: 58_000, sold: 22, stock: 18, old: 159_000, path: [[59, 119_000], [6, 109_000]], pace: [0.7, 0.9],
    rivals: [{ seller: "Namuna Idish", path: [[59, 121_000], [28, 116_000], [11, 112_000], [0, 104_000]], hours: 2 }, { seller: "Uy Bezagi (namuna)", path: [[59, 124_000], [19, 118_000]], hours: 5 }, { seller: "Oshxona 24 (namuna)", path: [[59, 129_000]], hours: 20 }] },
  { title: "Bolalar shapkasi, jun", ru: "Детская шапка, шерсть", variant: "qizil, 4-6 yosh", variantRu: "красный, 4-6 лет", category: 11597, litres: 1, price: 39_000, cost: 17_500, sold: 51, stock: 64, path: [[59, 45_000], [18, 42_000], [5, 39_000]], pace: [1.4, 1.7, 1.9], rivals: [{ seller: "Issiq Qish (namuna)", path: [[59, 46_000], [22, 41_000], [0, 33_000]], hours: 3 }] },
  { title: "Oshxona sochiqlari to'plami", ru: "Набор кухонных полотенец", variant: "5 dona", variantRu: "5 штук", category: 12674, litres: 2, price: 56_000, cost: 22_000, sold: 73, stock: 120, path: [[59, 56_000]], pace: [2.4],
    rivals: [{ seller: "Oshxona 24 (namuna)", path: [[59, 59_000], [6, 61_000]], hours: 4 }, { seller: "Uy Bezagi (namuna)", path: [[59, 64_500]], hours: 11 }, { seller: "Toza Uy (namuna)", path: [[59, 69_000], [25, 72_000]], hours: 30 }] },
  { title: "Telefon chexoli, shaffof", ru: "Чехол для телефона, прозрачный", variant: "universal", variantRu: "универсальный", category: 11937, litres: 1, price: 29_000, cost: 8_000, sold: 96, stock: 210, path: [[59, 32_000], [30, 29_000]], pace: [2.6, 3.2], promo: 26_900,
    rivals: [{ seller: "Gadjet Bozor (namuna)", path: [[59, 33_000], [34, 30_000], [2, 27_500]], hours: 7 }, { seller: "Telefon Olami (namuna)", path: [[59, 31_000], [15, 29_900]], hours: 12 }] },
  { title: "Simsiz quloqchin", ru: "Беспроводные наушники", variant: "oq", variantRu: "белый", category: 12980, litres: 1, price: 189_000, cost: 112_000, sold: 17, stock: 9, old: 229_000, path: [[59, 229_000], [12, 189_000]], pace: [0.3, 0.7],
    rivals: [{ seller: "Gadjet Bozor (namuna)", path: [[59, 219_000], [13, 189_000], [5, 178_000]], hours: 3 }, { seller: "Telefon Olami (namuna)", path: [[59, 210_000], [8, 195_000]], hours: 14 }, { seller: "Ovoz Texnika (namuna)", path: [[59, 235_000], [21, 210_000]], hours: 22 }] },
  { title: "Choyshablar to'plami, ikki kishilik", ru: "Комплект постельного белья, двуспальный", variant: "kulrang", variantRu: "серый", category: 13358, litres: 9, price: 249_000, cost: 148_000, sold: 12, stock: 15, path: [[59, 259_000], [20, 249_000]], pace: [0.4, 0.4], promo: 219_000,
    rivals: [{ seller: "Shirin Uyqu (namuna)", path: [[59, 262_000], [20, 251_600]], hours: 8 }, { seller: "Uy Bezagi (namuna)", path: [[59, 279_000]], hours: 16 }] },
  { title: "Yumshoq o'yinchoq, ayiq", ru: "Мягкая игрушка, медведь", variant: "40 sm", variantRu: "40 см", category: 12336, litres: 14, price: 95_000, cost: null, sold: 8, stock: 22, path: [[59, 95_000]], pace: [0.3],
    rivals: [{ seller: "Bolajon (namuna)", path: [[59, 99_000], [9, 89_000]], hours: 5 }, { seller: "O'yinchoq Dunyosi (namuna)", path: [[59, 104_000]], hours: 19 }] },
  { title: "Erkaklar futbolkasi, paxta", ru: "Мужская футболка, хлопок", variant: "qora, L", variantRu: "чёрный, L", category: 12147, litres: null, price: 69_000, cost: 31_000, sold: 45, stock: 77, path: [[59, 75_000], [27, 69_000]], pace: [1.1, 1.6], noSize: true },
  { title: "Ayollar ko'ylagi, uzun yengli", ru: "Женское платье с длинным рукавом", variant: "ko'k, L", variantRu: "синий, L", category: 14546, litres: 4, price: 79_000, cost: 50_000, sold: 21, stock: 17, path: [[59, 119_000], [24, 99_000], [9, 79_000]], pace: [0.3, 0.6, 0.9], group: 1,
    rivals: [{ seller: "Libos Uyi (namuna)", path: [[59, 109_000], [31, 95_000], [4, 89_000]], hours: 6 }, { seller: "Moda Savdo (namuna)", path: [[59, 104_000], [20, 94_000]], hours: 9 }] },
  { title: "Ayollar ko'ylagi, uzun yengli", ru: "Женское платье с длинным рукавом", variant: "qora, M", variantRu: "чёрный, M", category: 14546, litres: 4, price: 99_000, cost: 50_000, sold: 18, stock: 26, path: [[59, 119_000], [24, 99_000]], pace: [0.4, 0.6], group: 1,
    rivals: [{ seller: "Libos Uyi (namuna)", path: [[59, 109_000], [18, 95_000]], hours: 6 }, { seller: "Gulnoza Kiyim (namuna)", path: [[59, 112_000], [12, 104_000]], hours: 26 }] },
  { title: "Yozuv daftari, 96 varaq", ru: "Тетрадь, 96 листов", variant: "5 dona", variantRu: "5 штук", category: 0, litres: null, price: 48_000, cost: 21_000, sold: 37, stock: 140, path: [[59, 48_000]], pace: [1.2], table: true,
    rivals: [{ seller: "Maktab Mollari (namuna)", path: [[59, 50_000], [7, 53_000]], hours: 10 }, { seller: "Daftar.uz (namuna)", path: [[59, 55_000]], hours: 28 }] },
  { title: "Stol chirog'i, quvvatlanadigan", ru: "Настольная лампа, аккумуляторная", variant: "oq", variantRu: "белая", category: 0, litres: null, price: 115_000, cost: 88_000, sold: 14, stock: 11, path: [[59, 115_000]], pace: [0.5], table: true,
    rivals: [{ seller: "Yorug' Uy (namuna)", path: [[59, 128_000], [3, 119_000]], hours: 13 }] },
];


export const testShop = (now = new Date(), lang: User["lang"] = "uz") => shopOf(SEEDS, { marketplace: "yandex", commission: 1_500, delivery: 9_000 }, now, lang);
export const testAlerts = (now: Date) => alertsOf(testShop(now), now);
export function testPage(lang: User["lang"], now: Date) {
  const shop = testShop(now, lang);
  return { shop, ...shopView(shop, now) };
}
export function testContext(lang: User["lang"], market: MarketPack, rates: Rates, params: Record<string, string> = {}, now = new Date()): Context {
  const { user, products, history, changes, sales, read, rivals } = testShop(now, lang);
  return context({ user, products, history, changes, sales, read, rivals, offers: () => [], near: () => [], market, rates, now, params, t: translator(lang) });
}
