import { SNAPSHOT } from "@/market";
import type { User } from "@/db/repo";
import { currentMarket } from "@/server/market";
import { marketTypes } from "@/server/market-view";
import { rivalRows, shopView } from "@/server/overview";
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
