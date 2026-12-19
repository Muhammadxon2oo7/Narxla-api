import { context, type Context } from "@/analysis";
import { brandOf } from "@/core/same";
import type { User } from "@/db/repo";
import { translator } from "@/i18n";
import { SNAPSHOT, type MarketPack } from "@/market";
import type { Rates } from "@/market/cbu";
import { currentMarket } from "@/server/market";
import { marketTypes } from "@/server/market-view";
import { rivalRows, shopView } from "@/server/overview";
import { demoAt, DEMO_NEAR, demoShop } from "./index";

/** Namuna sahifalari haqiqiy do'kon sahifalari bilan bir xil shakldagi ma'lumot oladi. */
export function demoPage(lang: User["lang"]) {
  const shop = demoShop(lang);
  return { shop, ...shopView(shop, demoAt()) };
}
export async function demoMarket(lang: User["lang"]) {
  const shop = demoShop(lang);
  return { rows: rivalRows(shop.products, shop.rivals, demoAt(), shop.demand), market: marketTypes((await currentMarket()) ?? SNAPSHOT, shop.products, lang) };
}

/** Namuna do'kon ham haqiqiysi bilan bir xil tahlildan o'tadi. */
export function demoContext(lang: User["lang"], market: MarketPack, rates: Rates, params: Record<string, string> = {}): Context {
  const { user, products, history, changes, sales, read, rivals, demand } = demoShop(lang);
  const near = (brands: string[]) => DEMO_NEAR.filter((o) => brands.includes(brandOf(o.title) ?? ""));
  return context({ user, products, history, changes, sales, read, rivals, offers: () => [], demand, near, market, rates, now: demoAt(), params, t: translator(lang) });
}
