import prices from "../../data/demo/narxlar-2026-12-19.json";
import type { NearOffer } from "@/analysis/types";
import type { User } from "@/db/repo";
import type { DemoKin } from "@/server/kin";
import { tashkentDay } from "@/tariffs";
import alike from "../../data/demo/oxshash.json";
import more from "../../data/demo/qoshimcha-2026-12-19.json";
import { alertsOf, shopOf, type LivePrices, type Seed } from "./build";
import { DEMO_PAGES } from "./urls";

/**
 * Namuna do'kon. Raqobatchi do'konlarning narxi haqiqiy: shu kuni ochiq sahifalardan o'qilgan, havolasi bilan.
 * Sotuvchining o'z narxi, tannarxi, qoldig'i va savdosi namuna, ekranda shunday yozilgan.
 */
type Good = keyof typeof prices.goods;
/** Dastur bilan kelgan narxlarning eng oxirgisi shu paytda o'qilgan. */
export const DEMO_AT = new Date(Math.max(Date.parse(prices.at), ...more.flatMap((m) => m.offers.map((o) => Date.parse(o.seen_at)))));
const holder = globalThis as typeof globalThis & { __narxlaNamuna?: { live: LivePrices; kin: DemoKin; at: Date } };
/** Bazadagi yangi narxlar bo'lsa, namuna shulardan o'qiydi. Ularning eng yangisi namunaning "hozir"i: eskirgan narx yangi bo'lib ko'rinmaydi. */
export function setLive(live: LivePrices, kin: DemoKin = {}): void {
  const last = Object.values(live).map((x) => x.seen_at).sort().at(-1);
  holder.__narxlaNamuna = { live, kin, at: last && Date.parse(last) > DEMO_AT.getTime() ? new Date(last) : DEMO_AT };
}
export const demoAt = (): Date => holder.__narxlaNamuna?.at ?? DEMO_AT;
export const demoDay = (): string => tashkentDay(demoAt());
export const DEMO_NEAR = prices.near as NearOffer[];
/** Dastur bilan kelgan o'xshashlar: baza javob bermasa ham namuna bo'sh qolmaydi. */
const ALIKE = alike as unknown as DemoKin;
/** Bazadagisi yangiroq, lekin yarim yig'ilgan bo'lishi mumkin: har tovarda to'laroq ro'yxat olinadi, teng bo'lsa yangisi. */
const alikeNow = (): DemoKin => {
  const out: DemoKin = { ...ALIKE };
  for (const [id, x] of Object.entries(holder.__narxlaNamuna?.kin ?? {})) if (x.list.length >= (out[Number(id)]?.list.length ?? 0)) out[Number(id)] = x;
  return out;
};
const TABLE = { marketplace: "other", commission: 0, delivery: 25_000 } as const;

const own = (good: Good, s: Omit<Seed, "offers">): Seed => ({ ...s, page: DEMO_PAGES[good] ?? null, offers: prices.goods[good] });
const SEEDS: Seed[] = [
  own("tune520", { title: "JBL Tune 520BT quloqchin", ru: "Наушники JBL Tune 520BT", category: 12980, litres: 3, price: 449_000, cost: 365_000, sold: 19, stock: 24, path: [[59, 529_000], [24, 489_000], [9, 449_000]], pace: [0.3, 0.5, 0.8] }),
  own("kettle2", { title: "Xiaomi Electric Kettle 2 choynak", ru: "Электрочайник Xiaomi Electric Kettle 2", variant: "oq", variantRu: "белый", category: 12587, litres: 6, price: 489_000, cost: 290_000, sold: 26, stock: 31, path: [[59, 519_000], [17, 489_000]], pace: [0.6, 0.9] }),
  own("buds6play", { title: "Redmi Buds 6 Play quloqchin", ru: "Наушники Redmi Buds 6 Play", category: 12980, litres: 1, price: 179_000, cost: 118_000, sold: 41, stock: 55, path: [[59, 199_000], [21, 179_000]], pace: [0.9, 1.5] }),
  own("m185", { title: "Logitech M185 simsiz sichqoncha", ru: "Беспроводная мышь Logitech M185", category: 13187, litres: 1, price: 149_000, cost: 76_000, sold: 38, stock: 60, old: 189_000, path: [[59, 159_000], [6, 149_000]], pace: [1.1, 1.4] }),
  own("k380", { title: "Logitech K380 klaviatura", ru: "Клавиатура Logitech K380", variant: "to'q kulrang", variantRu: "тёмно-серый", category: 13076, litres: 2, price: 529_000, cost: 330_000, sold: 12, stock: 14, path: [[59, 559_000], [28, 529_000]], pace: [0.3, 0.4], group: 5 }),
  own("k380", { title: "Logitech K380 klaviatura", ru: "Клавиатура Logitech K380", variant: "oq", variantRu: "белый", category: 13076, litres: 2, price: 619_000, cost: 330_000, sold: 5, stock: 16, path: [[59, 619_000]], pace: [0.2], group: 5 }),
  own("xm5", { title: "Sony WH-1000XM5 quloqchin", ru: "Наушники Sony WH-1000XM5", category: 12980, litres: 5, price: 3_190_000, cost: 2_050_000, sold: 4, stock: 6, path: [[59, 3_390_000], [33, 3_190_000]], pace: [0.1, 0.15], promo: 2_990_000 }),
  own("major5", { title: "Marshall Major V quloqchin", ru: "Наушники Marshall Major V", category: 12980, litres: 3, price: 1_399_000, cost: 850_000, sold: 9, stock: 12, old: 1_599_000, path: [[59, 1_599_000], [12, 1_399_000]], pace: [0.15, 0.35], promo: 1_199_000 }),
  own("wd3", { title: "Karcher WD 3 changyutgich", ru: "Пылесос Karcher WD 3", variant: "sariq", variantRu: "жёлтый", category: 12894, litres: 45, price: 1_690_000, cost: 1_180_000, sold: 6, stock: 7, path: [[59, 1_690_000]], pace: [0.2] }),
  own("band10", { title: "Xiaomi Smart Band 10", ru: "Xiaomi Smart Band 10", category: 11939, litres: 1, price: 679_000, cost: null, sold: 22, stock: 30, path: [[59, 699_000], [15, 679_000]], pace: [0.6, 0.8] }),
  own("c6u", { title: "TP-Link Archer C6U router", ru: "Роутер TP-Link Archer C6U", variant: "AC1200", variantRu: "AC1200", category: 13879, litres: null, price: 629_000, cost: 430_000, sold: 15, stock: 20, path: [[59, 629_000]], pace: [0.5], noSize: true }),
  own("me83", { title: "Samsung ME83KRW-1 mikroto'lqinli pech", ru: "Микроволновая печь Samsung ME83KRW-1", variant: "oq", variantRu: "белая", category: 13265, litres: 60, price: 1_899_000, cost: 1_350_000, sold: 7, stock: 9, path: [[59, 1_999_000], [20, 1_899_000]], pace: [0.15, 0.25] }),
  own("g102", { title: "Logitech G102 LIGHTSYNC sichqoncha", ru: "Мышь Logitech G102 LIGHTSYNC", category: 12270, litres: 1, price: 259_000, cost: 180_000, sold: 29, stock: 40, path: [[59, 259_000]], pace: [0.95] }),
  own("c200", { title: "Rapoo C200 veb-kamera", ru: "Веб-камера Rapoo C200", variant: "qora", variantRu: "чёрный", category: 0, litres: null, price: 315_000, cost: 210_000, sold: 11, stock: 18, path: [[59, 315_000]], pace: [0.35], table: true }),
  own("lbp6030", { title: "Canon LBP6030 printer", ru: "Принтер Canon LBP6030", variant: "oq", variantRu: "белый", category: 0, litres: null, price: 2_190_000, cost: 1_790_000, sold: 3, stock: 28, path: [[59, 2_190_000]], pace: [0.1], table: true }),
  ...(more as Seed[]).map((s) => ({ ...s, page: DEMO_PAGES[s.title] ?? null })),
];

export const demoShop = (lang: User["lang"] = "uz") => shopOf(SEEDS, TABLE, demoAt(), lang, { live: holder.__narxlaNamuna?.live ?? {}, kin: alikeNow(), grow: true });
export const demoAlerts = (lang: User["lang"] = "uz") => alertsOf(demoShop(lang), demoAt());
