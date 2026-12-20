import { readKind } from "@/collect/seek";
import { brandOf } from "@/core/same";
import type { Db } from "@/db";
import { searchLatin } from "@/i18n/script";
import { errorKind, log } from "@/server/log";
import { BATCH, Busy, readTitles, type Reading, type Transport } from "./groq";
import { kindName } from "./kinds";

/** Bepul tarifda kuniga 100 ta so'rov bor, ozgina zaxira qoldiriladi. */
const DAILY = 90;
const numbers = (s: string): string[] => searchLatin(s).match(/\d+/g) ?? [];

/** Brendi va raqami o'zi tushunarli nom: bunga yordam kerak emas. */
export const plainName = (title: string) => brandOf(title) !== null && /\d/.test(title);

/**
 * Javob tekshirilmasdan ishlatilmaydi: odam yozmagan raqam qo'shilgan, brendi almashgan yoki
 * biz tanimaydigan brend bo'lsa, nom o'z holicha qoladi. Narxga bu javobning aloqasi yo'q.
 */
export function standard(title: string, r: Reading | undefined): string | null {
  if (!r?.clear || !r.brand.trim() || !r.model.trim()) return null;
  const name = `${searchLatin(r.model).startsWith(searchLatin(r.brand)) ? "" : `${r.brand} `}${r.model} ${r.spec}`.replace(/\s+/g, " ").trim();
  if (!/^[\p{Script=Latin}\d\s/+.,()&'"-]{3,200}$/u.test(name)) return null;
  const given = numbers(title);
  if (numbers(name).some((n) => !given.includes(n))) return null;
  const [was, now] = [brandOf(title), brandOf(name)];
  return now === null || (was !== null && was !== now) ? null : name;
}

export const aliasOf = (db: Db, title: string): string | null =>
  (db.prepare("SELECT name FROM names WHERE title = ?").get(title) as { name: string | null } | undefined)?.name ?? null;

/** Tovar turi: faqat kirill harflari va ichida ot bor. Boshqacha javob olinmaydi. */
const kindFrom = (r: Reading | undefined): string => { const k = (r?.kind ?? "").toLowerCase().replace(/\s+/g, " ").trim(); return /^[а-яё]{3,}(?: [а-яё]{2,}){0,5}$/.test(k) && readKind(k).head ? k : ""; };
/** Tovar turi ruscha: avval o'z lug'atimizdan, u bilmasa aniqlangani. */
export const kindOf = (db: Db, title: string): string | null =>
  kindName(title) ?? ((db.prepare("SELECT kind FROM names WHERE kind <> '' AND (title = @title OR substr(title, 1, length(@title) + 1) = @title || ' ') LIMIT 1").get({ title }) as { kind: string } | undefined)?.kind ?? null);

const holder = globalThis as typeof globalThis & { __narxlaNom?: number };
/** Tushunarsiz nomlarning bir to'plamini aniqlaydi. Har nom bir marta so'raladi. Kalit bo'lmasa, hech narsa qilmaydi. */
export async function nameGoods(db: Db, titles: string[], o: { key?: string | undefined; model?: string | undefined; now?: Date; transport?: Transport } = {}): Promise<number> {
  const key = o.key ?? process.env.GROQ_API_KEY?.trim();
  const now = o.now ?? new Date();
  if (!key || (holder.__narxlaNom ?? 0) > now.getTime()) return 0;
  const known = db.prepare("SELECT kind FROM names WHERE title = ?");
  // Aniq modeli ham, turi ham o'zidan bilinadigan nom so'ralmaydi.
  const unclear = (t: string) => { const was = known.get(t) as { kind: string | null } | undefined; return was ? was.kind === null && kindName(t) === null : !plainName(t) || kindName(t) === null; };
  const ask = [...new Set(titles)].filter((t) => t.length >= 3 && unclear(t)).slice(0, BATCH);
  if (ask.length === 0) return 0;
  const day = now.toISOString().slice(0, 10);
  const { n } = db.prepare("INSERT INTO names_asked (day, n) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1 RETURNING n").get(day) as { n: number };
  if (n > DAILY) return 0;
  try {
    const list = await readTitles(ask, key, o.model ?? (process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b"), o.transport);
    const put = db.prepare("INSERT OR REPLACE INTO names (title, name, kind, at) VALUES (?, ?, ?, ?)");
    let found = 0;
    db.transaction(() => ask.forEach((t, i) => { const r = list.find((x) => x.i === i), name = standard(t, r); put.run(t, name, kindFrom(r), now.toISOString()); if (name) found++; }))();
    log("names", { count: found });
    return found;
  } catch (e) {
    holder.__narxlaNom = now.getTime() + (e instanceof Busy ? e.seconds : 600) * 1_000;
    log("job_failed", { job: "names", kind: e instanceof Error && /^groq: \d{3}$/.test(e.message) ? e.message : errorKind(e) });
    return 0;
  }
}
/** Testlar uchun: kutish vaqtini bekor qiladi. */
export const resume = () => { delete holder.__narxlaNom; };
