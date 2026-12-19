import { setLive } from "@/demo";
import { api } from "./api";

const HALF_HOUR = 1_800_000;
const holder = globalThis as typeof globalThis & { __narxlaNamunaVaqt?: number };
/** Namuna do'kondagi raqobatchi narxlari va o'xshash tovarlar bazadagi kuzatuvdan yangilanadi. Javob kelmasa, dastur bilan kelgan narxlar o'z vaqti bilan qoladi. */
export async function freshDemo(now = Date.now()): Promise<void> {
  if (now - (holder.__narxlaNamunaVaqt ?? 0) < HALF_HOUR) return;
  holder.__narxlaNamunaVaqt = now;
  const fresh = Promise.all([api.demoPrices(), api.demoKin().catch(() => null)]).then(([live, kin]) => { if (live) setLive(live, kin ?? {}); }, () => undefined);
  await Promise.race([fresh, new Promise((r) => setTimeout(r, 1_500))]);
}
