import { SNAPSHOT } from "@/market";
import type { User } from "@/db/repo";
import { currentMarket } from "@/server/market";
import { marketTypes } from "@/server/market-view";
import { rivalRows, shopView } from "@/server/overview";
import { context, type Context } from "@/analysis";
import { translator } from "@/i18n";
import type { MarketPack } from "@/market";
import type { Rates } from "@/market/cbu";
import { demoShop } from "./index";

/** Namuna sahifalari haqiqiy do'kon sahifalari bilan bir xil shakldagi ma'lumot oladi. */
export function demoPage(lang: User["lang"], now = new Date()) {
  const shop = demoShop(now, lang);
  return { shop, ...shopView(shop, now) };
}
export async function demoMarket(lang: User["lang"], now = new Date()) {
  const shop = demoShop(now, lang);
  return { rows: rivalRows(shop.products, shop.rivals, now), market: marketTypes((await currentMarket()) ?? SNAPSHOT, shop.products, lang) };
}

/** Namuna do'kon ham haqiqiysi bilan bir xil tahlildan o'tadi. Do'konlardan qidiruv unda yo'q. */
export function demoContext(lang: User["lang"], market: MarketPack, rates: Rates, params: Record<string, string> = {}, now = new Date()): Context {
  const { user, products, history, changes, sales, read, rivals } = demoShop(now, lang);
  return context({ user, products, history, changes, sales, read, rivals, offers: () => [], near: () => [], market, rates, now, params, t: translator(lang) });
}
