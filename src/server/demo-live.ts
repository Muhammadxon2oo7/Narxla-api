import { setLive } from "@/demo";
import { api } from "./api";

const HALF_HOUR = 1_800_000, AGAIN = 60_000;
const holder = globalThis as typeof globalThis & { __narxlaNamunaVaqt?: number; __narxlaNamuna?: Promise<boolean>; __narxlaNamunaBor?: boolean };
/**
 * Namuna do'kondagi raqobatchi narxlari va o'xshash tovarlar bazadagi kuzatuvdan yangilanadi.
 * Birinchi marta javob uzoqroq kutiladi: aks holda bir sahifada kechagi, boshqasida bugungi vaqt chiqib qolardi. Javob kelmasa, bir daqiqadan keyin qayta so'raladi.
 */
export async function freshDemo(now = Date.now()): Promise<void> {
  if (now - (holder.__narxlaNamunaVaqt ?? 0) >= HALF_HOUR) {
    holder.__narxlaNamunaVaqt = now;
    holder.__narxlaNamuna = Promise.all([api.demoPrices(), api.demoKin().catch(() => null)]).then(
      ([live, kin]) => { if (live) setLive(live, kin ?? {}); return Boolean(live); }, () => false,
    ).then((ok) => { if (ok) holder.__narxlaNamunaBor = true; else holder.__narxlaNamunaVaqt = now - HALF_HOUR + AGAIN; return ok; });
  } else if (holder.__narxlaNamunaBor) return;
  await Promise.race([holder.__narxlaNamuna, new Promise((r) => setTimeout(r, holder.__narxlaNamunaBor ? 1_500 : 4_000))]);
}
