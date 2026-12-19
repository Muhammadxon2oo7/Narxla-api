import type { Alert, PriceChange, PriceDay, Product, Rival, SalesDay, User } from "@/db/repo";
import { inScript } from "@/i18n";
import { board, oldPriceOf } from "@/server/board";
import { adviceFor, adviceMap, asPrice } from "@/server/watch";
import { advisedPrice, cheapest } from "@/core/advice";
import { tashkentDay } from "@/tariffs";

/**
 * Namuna do'kon. Hamma tovar, narx va savdo soni o'ylab topilgan; komissiya va tariflar haqiqiy jadvaldan.
 * Bazaga yozilmaydi, haqiqiy do'kon ma'lumoti bilan bitta joyda uchramaydi.
 */
export const DEMO_USER: User = {
  id: 0, telegram_id: null, lang: "uz", tax_regime: "yatt", ads: 500, returns: 500, payout: "biweekly", margin: 2_000, notify: 1, name: null, digest: 0, quiet_from: 23, quiet_to: 8,
};

/** Ikkinchi do'kon jadvaldan qo'shilgan: undagi foiz va yetkazish puli ham namuna. */
export const DEMO_SHOPS = [
  { id: 0, marketplace: "uzum", commission: null, delivery: null },
  { id: 1, marketplace: "yandex", commission: 1_500, delivery: 9_000 },
] as const;

interface Seed {
  title: string;
  ru: string;
  variant: string;
  variantRu: string;
  category: number;
  litres: number | null;
  price: number;
  cost: number | null;
  sold: number;
  stock: number;
  old?: number;
  /** Narx tarixi: [necha kun oldingacha, narx], eskisidan yangisiga. */
  path: [number, number][];
  /** Kunlik sotuv har narxda: `path` bilan bir xil tartibda. */
  pace: number[];
  /** Bir tovarning turlari shu raqam bilan birlashadi. */
  group?: number;
  /** Uzum aksiyasi: taklif qilingan narx yoki null, agar tovar allaqachon qatnashayotgan bo'lsa. */
  promo?: number;
  /** Kabinetda qadoq o'lchami yozilmagan. */
  noSize?: true;
  /** Ikkinchi namuna do'kon: tarifini egasi o'zi yozgan. */
  table?: true;
  /** Raqobatchi narxi ham tarix bilan: [necha kun oldin, narx]. `hours`: oxirgi ko'rilgani. */
  rivals?: { seller: string; path: [number, number][]; hours: number }[];
}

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

const dayBack = (now: Date, n: number) => tashkentDay(new Date(now.getTime() - n * 86_400_000));

export function demoShop(now = new Date(), lang: User["lang"] = "uz") {
  const at = new Date(now.getTime() - 48 * 60_000).toISOString();
  const products: Product[] = SEEDS.map((s, i) => ({
    id: i + 1, shop_id: s.table ? 1 : 0, marketplace: s.table ? "yandex" : "uzum", external_product: 900_000 + (s.group ?? i + 1), external_sku: 910_001 + i, code: null,
    title: lang === "ru" ? s.ru : inScript(lang, s.title), variant: lang === "ru" ? s.variantRu : inScript(lang, s.variant),
    category_name: null, category_id: s.table ? null : s.category, litres: s.litres, price: s.price, stock: s.stock,
    uzum_litres: s.noSize ? 0 : null, own_commission: null, own_logistics: null,
    shop_commission: s.table ? DEMO_SHOPS[1]!.commission : null, shop_delivery: s.table ? DEMO_SHOPS[1]!.delivery : null,
    promo_price: s.promo ?? null, promo_name: null, promo_until: s.promo ? new Date(now.getTime() + 12 * 86_400_000).toISOString() : null, promo_in: 0,
    uzum_cost: null, uzum_commission: null, fact_commission: null, fact_logistics: null, fact_returns: null,
    sold30: s.sold, old_price: s.old ?? null, discount_start: null, state: null, active: 1, muted: 0, rule: "cheaper", seen_at: at,
    cost: s.cost, cost_at: s.cost === null ? null : at,
  }));
  const daily = (path: [number, number][]) =>
    Array.from({ length: 60 }, (_, k): PriceDay => {
      const price = path.filter(([from]) => from >= 59 - k).at(-1)![1];
      return { day: dayBack(now, 59 - k), low: price, high: price, last: price };
    });
  const histories = new Map(SEEDS.map((s, i) => [i + 1, daily(s.path)]));
  const rivalDays = new Map(SEEDS.flatMap((s, i) => (s.rivals ?? []).map((r, n) => [(i + 1) * 10 + n, daily(r.path)] as const)));
  const rivals = SEEDS.flatMap((s, i) =>
    (s.rivals ?? []).map((r, n): Rival => {
      const seen = new Date(now.getTime() - r.hours * 3_600_000).toISOString();
      const [from, price] = r.path.at(-1)!;
      const prev = r.path.at(-2)?.[1] ?? null;
      return { id: (i + 1) * 10 + n, product_id: i + 1, external_product: null, external_sku: null, url: null, title: products[i]!.title, seller: inScript(lang, r.seller), price, prev, changed_at: prev === null ? null : from === 0 ? seen : new Date(now.getTime() - from * 86_400_000).toISOString(), in_stock: 1, source: "page", seen_at: seen };
    }),
  );
  const changes = SEEDS.flatMap((s, i) =>
    s.path.slice(1).map(([from, price], n): PriceChange => ({ id: (i + 1) * 10 + n, product_id: i + 1, was: s.path[n]![1], price, advised: null, day: dayBack(now, from), at: new Date(now.getTime() - from * 86_400_000).toISOString() })),
  ).sort((a, b) => (a.day < b.day ? 1 : -1));
  // Kunlik sotuv o'rtachadan tekis chiqariladi: tasodif yo'q, har ochilganda bir xil.
  const sales = SEEDS.flatMap((s, i) => {
    if (s.table) return [];
    let carry = (i * 0.37) % 1;
    return Array.from({ length: 59 }, (_, k): SalesDay => {
      const back = 59 - k;
      const at = s.path.findLastIndex(([from]) => from >= back);
      const weekday = [0.8, 0.9, 1, 1, 1.1, 1.3, 0.9][(k + i) % 7]!;
      carry += s.pace[at]! * weekday;
      const sold = Math.floor(carry);
      carry -= sold;
      return { product_id: i + 1, day: dayBack(now, back), sold, price: s.path[at]![1] };
    }).filter((d) => d.sold > 0);
  });
  const read = Array.from({ length: 59 }, (_, k) => ({ shop_id: 0, day: dayBack(now, 59 - k) }));
  const user = { ...DEMO_USER, lang };
  return { user, advices: adviceMap(user, products, rivals, changes, now), products, history: (id: number) => histories.get(id) ?? [], rivalDays: (id: number) => rivalDays.get(id) ?? [], rivals, changes, sales, read, syncedAt: at };
}

/** Namuna ogohlantirishlar namuna do'konning o'z hisobidan olinadi, alohida o'ylab topilmaydi. */
export function demoAlerts(now = new Date(), lang: User["lang"] = "uz"): Alert[] {
  const shop = demoShop(now, lang);
  const byId = new Map(shop.products.map((p) => [p.id, p]));
  const out: Alert[] = [];
  for (const i of board(shop.user, shop.products, shop.history).items) {
    const p = byId.get(i.id)!;
    const add = (kind: Alert["kind"], v: Partial<Alert>) =>
      out.push({ id: out.length + 1, user_id: 0, product_id: p.id, shop_id: 0, kind, price: p.price, floor: null, profit: null, lowest: null, was: null, rival: null, advice: null, created_at: shop.syncedAt, sent_at: null, seen_at: null, title: p.title, variant: p.variant, ...v });
    if (i.state === "loss" || i.state === "attention") add(i.state, { floor: i.floor, profit: i.result!.profit });
    const mine = shop.rivals.filter((r) => r.product_id === p.id);
    const r = mine.find((x) => x.id === cheapest(mine.map(asPrice), now.getTime())?.id);
    if (r?.prev && r.changed_at && now.getTime() - Date.parse(r.changed_at) < 3 * 86_400_000 && r.prev > r.price && r.price < p.price) {
      const a = adviceFor(shop.user, p, mine, shop.changes.filter((c) => c.product_id === p.id), now);
      add(a.kind === "below_floor" ? "rival_floor" : "rival", { was: r.prev, rival: r.price, advice: advisedPrice(a), profit: a.kind === "move" ? a.profit : null, floor: a.kind === "below_floor" ? a.price : null, created_at: r.changed_at });
    }
    if (i.oldPrice === "too_high") add("old_price", { price: p.old_price, lowest: oldPriceOf(p, shop.history(p.id)).lowest });
  }
  return out;
}
