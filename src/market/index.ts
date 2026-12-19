import snapshot from "../../data/market/siat-2026-12-19.json";
import type { Db } from "@/db";
import { errorKind, log } from "@/server/log";
import { categories, category, tashkentDay } from "@/tariffs";
import { marketCode, type MarketCode } from "./map";
import { ALL, FOODS, GOODS, newer, type MarketPack } from "./pack";
import { readMarket } from "./siat";

export * from "./pack";

/** Dastur bilan birga keladigan nusxa: tarmoq va baza bo'lmasa ham bo'lim ishlaydi. */
export const SNAPSHOT = snapshot as MarketPack;

type Known = { category_id: number | null; category_name: string | null; marketplace: string };
let byLeaf: Map<string, string | null> | null = null;
/** Uzum faqat toifa nomini bergan bo'lsa: shu nomdagi hamma toifa bitta turga tegishli bo'lgandagina olinadi. */
function codeByName(name: string): MarketCode | null {
  if (!byLeaf) {
    byLeaf = new Map();
    for (const c of categories()) {
      const key = c.path.at(-1)!.toLowerCase();
      const code = JSON.stringify(marketCode(c.path));
      byLeaf.set(key, byLeaf.has(key) && byLeaf.get(key) !== code ? null : code);
    }
  }
  const found = byLeaf.get(name.trim().toLowerCase());
  return found ? (JSON.parse(found) as MarketCode | null) : null;
}
/** Tovarning bozordagi turi va u kiradigan katta guruh. */
export function marketOf(p: Known): { code: MarketCode | null; group: string } {
  const path = p.category_id === null ? null : category(p.category_id)?.path;
  if (path) return { code: marketCode(path), group: path[0] === "Продукты питания" ? FOODS : GOODS };
  return { code: p.category_name ? codeByName(p.category_name) : null, group: p.marketplace === "uzum" ? GOODS : ALL };
}

const DAY = 86_400_000;
export function storedMarket(db: Db): MarketPack {
  const row = db.prepare("SELECT body FROM market WHERE id = 1").get() as { body: string | null } | undefined;
  return newer(SNAPSHOT, row?.body ? (JSON.parse(row.body) as MarketPack) : null);
}
/** Kuniga bir marta. Manba javob bermasa yoki shakli o'zgarsa, oldingi nusxa qoladi va ertaga qayta uriniladi. */
export async function refreshMarket(db: Db, now = new Date(), transport?: Parameters<typeof readMarket>[2]): Promise<boolean> {
  const tried = (db.prepare("SELECT tried_at FROM market WHERE id = 1").get() as { tried_at: string } | undefined)?.tried_at;
  if (tried && now.getTime() - Date.parse(tried) < DAY) return false;
  db.prepare("INSERT INTO market (id, tried_at) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET tried_at = excluded.tried_at").run(now.toISOString());
  try {
    const pack = await readMarket(storedMarket(db), tashkentDay(now), transport);
    db.prepare("UPDATE market SET body = ? WHERE id = 1").run(JSON.stringify(pack));
    log("market", { status: pack.index.months.at(-1)! });
    return true;
  } catch (e) {
    log("job_failed", { job: "market", kind: errorKind(e) });
    return false;
  }
}
