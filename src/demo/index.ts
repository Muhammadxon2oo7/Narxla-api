import type { Alert, PriceDay, Product, User } from "@/db/repo";
import { inScript } from "@/i18n";
import { board, oldPriceOf } from "@/server/board";
import { tashkentDay } from "@/tariffs";

/**
 * Namuna do'kon. Hamma tovar, narx va savdo soni o'ylab topilgan; komissiya va tariflar haqiqiy jadvaldan.
 * Bazaga yozilmaydi, haqiqiy do'kon ma'lumoti bilan bitta joyda uchramaydi.
 */
export const DEMO_USER: User = {
  id: 0, telegram_id: null, lang: "uz", tax_regime: "yatt", ads: 500, returns: 500, payout: "biweekly", margin: 2_000, notify: 1, name: null, digest: 0, quiet_from: 23, quiet_to: 8,
};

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
}

const SEEDS: Seed[] = [
  { title: "Ayollar ko'ylagi, uzun yengli", ru: "Женское платье с длинным рукавом", variant: "ko'k, M", variantRu: "синий, M", category: 14546, litres: 4, price: 79_000, cost: 50_000, sold: 34, stock: 41, path: [[59, 119_000], [24, 99_000], [9, 79_000]] },
  { title: "Termos, po'lat, 1 litr", ru: "Термос стальной, 1 литр", variant: "kumushrang", variantRu: "серебристый", category: 11931, litres: 3, price: 109_000, cost: 58_000, sold: 22, stock: 18, old: 159_000, path: [[59, 119_000], [6, 109_000]] },
  { title: "Bolalar shapkasi, jun", ru: "Детская шапка, шерсть", variant: "qizil, 4-6 yosh", variantRu: "красный, 4-6 лет", category: 11597, litres: 1, price: 39_000, cost: 17_500, sold: 51, stock: 64, path: [[59, 45_000], [18, 42_000], [5, 39_000]] },
  { title: "Oshxona sochiqlari to'plami", ru: "Набор кухонных полотенец", variant: "5 dona", variantRu: "5 штук", category: 12674, litres: 2, price: 56_000, cost: 22_000, sold: 73, stock: 120, path: [[59, 56_000]] },
  { title: "Telefon chexoli, shaffof", ru: "Чехол для телефона, прозрачный", variant: "universal", variantRu: "универсальный", category: 11937, litres: 1, price: 29_000, cost: 8_000, sold: 96, stock: 210, path: [[59, 32_000], [30, 29_000]] },
  { title: "Simsiz quloqchin", ru: "Беспроводные наушники", variant: "oq", variantRu: "белый", category: 12980, litres: 1, price: 189_000, cost: 112_000, sold: 17, stock: 9, old: 229_000, path: [[59, 229_000], [12, 189_000]] },
  { title: "Choyshablar to'plami, ikki kishilik", ru: "Комплект постельного белья, двуспальный", variant: "kulrang", variantRu: "серый", category: 13358, litres: 9, price: 249_000, cost: 148_000, sold: 12, stock: 15, path: [[59, 259_000], [20, 249_000]] },
  { title: "Yumshoq o'yinchoq, ayiq", ru: "Мягкая игрушка, медведь", variant: "40 sm", variantRu: "40 см", category: 12336, litres: 14, price: 95_000, cost: null, sold: 8, stock: 22, path: [[59, 95_000]] },
  { title: "Erkaklar futbolkasi, paxta", ru: "Мужская футболка, хлопок", variant: "qora, L", variantRu: "чёрный, L", category: 12147, litres: null, price: 69_000, cost: 31_000, sold: 45, stock: 77, path: [[59, 75_000], [27, 69_000]] },
];

const dayBack = (now: Date, n: number) => tashkentDay(new Date(now.getTime() - n * 86_400_000));

export function demoShop(now = new Date(), lang: User["lang"] = "uz") {
  const at = new Date(now.getTime() - 48 * 60_000).toISOString();
  const products: Product[] = SEEDS.map((s, i) => ({
    id: i + 1, shop_id: 0, external_product: 900_001 + i, external_sku: 910_001 + i,
    title: lang === "ru" ? s.ru : inScript(lang, s.title), variant: lang === "ru" ? s.variantRu : inScript(lang, s.variant),
    category_name: null, category_id: s.category, litres: s.litres, price: s.price, stock: s.stock,
    uzum_cost: null, uzum_commission: null, fact_commission: null, fact_logistics: null, fact_returns: null,
    sold30: s.sold, old_price: s.old ?? null, discount_start: null, state: null, active: 1, muted: 0, seen_at: at,
    cost: s.cost, cost_at: s.cost === null ? null : at,
  }));
  const histories = new Map<number, PriceDay[]>(
    SEEDS.map((s, i) => {
      const days: PriceDay[] = [];
      for (let back = 59; back >= 0; back--) {
        const price = s.path.filter(([from]) => from >= back).at(-1)![1];
        days.push({ day: dayBack(now, back), low: price, high: price, last: price });
      }
      return [i + 1, days];
    }),
  );
  return { user: { ...DEMO_USER, lang }, products, history: (id: number) => histories.get(id) ?? [], syncedAt: at };
}

/** Namuna ogohlantirishlar namuna do'konning o'z hisobidan olinadi, alohida o'ylab topilmaydi. */
export function demoAlerts(now = new Date(), lang: User["lang"] = "uz"): Alert[] {
  const shop = demoShop(now, lang);
  const byId = new Map(shop.products.map((p) => [p.id, p]));
  const out: Alert[] = [];
  for (const i of board(shop.user, shop.products, shop.history).items) {
    const p = byId.get(i.id)!;
    const add = (kind: Alert["kind"], v: Partial<Alert>) =>
      out.push({ id: out.length + 1, user_id: 0, product_id: p.id, shop_id: 0, kind, price: p.price, floor: null, profit: null, lowest: null, created_at: shop.syncedAt, sent_at: null, seen_at: null, title: p.title, variant: p.variant, ...v });
    if (i.state === "loss" || i.state === "attention") add(i.state, { floor: i.floor, profit: i.result!.profit });
    if (i.oldPrice === "too_high") add("old_price", { price: p.old_price, lowest: oldPriceOf(p, shop.history(p.id)).lowest });
  }
  return out;
}
