import { newer, SNAPSHOT, type MarketPack } from "@/market";
import { api } from "./api";

const HOUR = 3_600_000;
const holder = globalThis as typeof globalThis & { __narxlaMarket?: { at: number; pack: MarketPack } };
/** Sahifalar uchun eng yangi nusxa. Ma'lumot oyda bir marta o'zgaradi, shuning uchun serverdan soatiga bir marta so'raladi va u kutib turilmaydi. */
export async function currentMarket(now = Date.now()): Promise<MarketPack> {
  const known = holder.__narxlaMarket;
  if (known && now - known.at < HOUR) return known.pack;
  // Javob kelguncha boshqa sahifalar ham qo'ldagi nusxadan foydalanadi.
  holder.__narxlaMarket = { at: now, pack: known?.pack ?? SNAPSHOT };
  const fresh = api.market().catch(() => null).then((p) => {
    if (p) holder.__narxlaMarket = { at: now, pack: newer(known?.pack ?? SNAPSHOT, p) };
  });
  await Promise.race([fresh, new Promise((r) => setTimeout(r, 2_000))]);
  return holder.__narxlaMarket.pack;
}
