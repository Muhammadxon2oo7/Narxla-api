import { freshDemo } from "./demo-live";
import { briefs, run, type Brief, type ModuleId, type Result } from "@/analysis";
import type { SavedView } from "@/db/repo";
import { demoContext } from "@/demo/pages";
import type { Lang } from "@/i18n";
import { RATES } from "@/market/cbu";
import { api } from "./api";
import { currentMarket } from "./market";

/** Do'koni bor odamga o'ziniki, qolganlarga namuna do'konning o'sha tahlili. */
async function sample(lang: Lang, params: Record<string, string> = {}) {
  await freshDemo();
  const [market, live] = await Promise.all([currentMarket(), api.sources().catch(() => null)]);
  return demoContext(lang, market, live?.rates ?? RATES, params);
}
export async function questions(lang: Lang): Promise<{ real: boolean; briefs: Brief[]; views: SavedView[] }> {
  const own = await api.questions();
  return own ? { real: true, ...own } : { real: false, briefs: briefs(await sample(lang)), views: [] };
}
export async function analysis(lang: Lang, id: ModuleId, params: Record<string, string>): Promise<{ real: boolean; result: Result }> {
  const own = await api.analysis(id, params);
  return own ? { real: true, result: own } : { real: false, result: run(id, await sample(lang, params)) };
}
/** Manzildagi qiymatlar: takrori va uzun matn olinmaydi. */
export const given = (v: Record<string, string | string[] | undefined>): Record<string, string> =>
  Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (typeof x === "string" && x !== "" && k.length <= 20 ? [[k, x.slice(0, 60)]] : [])).slice(0, 20));
