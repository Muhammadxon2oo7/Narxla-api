import type { Lang } from "@/db/repo";
import { softenMonths, toCyrillic } from "./script";
import type { MessageKey } from "./uz";

export type { Lang, MessageKey };
export type Messages = Record<MessageKey, string>;
export type Vars = Record<string, string | number>;

/** o' va g' uchun U+02BB, tutuq uchun U+02BC. */
export const uzbekMarks = (s: string) => s.replace(/([OoGg])'/g, "$1\u02BB").replace(/'/g, "\u02BC").replace(/"([^"]*)"/g, "«$1»");

/** Egasi yozmagan, bizning o'zbekcha matnni (masalan, tovar nomi) tanlangan yozuvga o'giradi. */
export const inScript = (lang: Lang, text: string) => (lang === "uzc" ? toCyrillic(uzbekMarks(text)) : lang === "uz" ? uzbekMarks(text) : text);

/** Tovar nomi: brend va model (bosh harfli yoki raqamli so'z) o'z yozuvida qoladi, qolgani tanlangan yozuvga o'tadi. */
export const goodInScript = (lang: Lang, title: string) => title.split(" ").map((w) => (/\p{Lu}|\d/u.test(w) ? w : inScript(lang, w))).join(" ");

export function fill(template: string, vars: Vars = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

const NBSP = "\u00A0";
/** 1234567 -> "1 234 567", manfiy uchun haqiqiy minus. */
export const num = (n: number) => (n < 0 ? "\u2212" : "") + Math.abs(Math.trunc(n)).toString().replace(/\B(?=(\d{3})+$)/g, NBSP);
export const pct = (bp: number) => {
  const whole = Math.trunc(bp / 100);
  const rest = Math.abs(bp % 100);
  return `${whole}${rest ? `,${String(rest).padStart(2, "0").replace(/0$/, "")}` : ""}%`;
};
/** Foiz belgisisiz: "89 foizini" kabi gaplar uchun. */
export const pctNum = (bp: number) => pct(bp).slice(0, -1);
/** Uzum 10 tadan keyin aniq son yozmaydi: "900+" kamida 900 degani. */
export const atLeast = (n: number) => (n >= 10 ? `${num(n)}+` : num(n));
export const times10 = (t: number) => (t % 10 === 0 ? String(t / 10) : `${Math.trunc(t / 10)},${t % 10}`);

const MONTHS: Record<"uz" | "ru", string[]> = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
};
/** "2026-12-19" -> "19-dekabr" / "19 декабря" */
export function dayName(lang: Lang, day: string, year = false): string {
  const [y, m, d] = day.slice(0, 10).split("-").map(Number) as [number, number, number];
  if (lang === "ru") return `${d} ${MONTHS.ru[m - 1]}${year ? ` ${y}` : ""}`;
  const month = inScript(lang, MONTHS.uz[m - 1]!);
  return year ? `${y}-${lang === "uzc" ? "йил" : "yil"} ${d}-${month}` : `${d}-${month}`;
}
/** "2026-11" -> "2026-yil noyabr" / "ноябрь 2026" */
export function monthName(lang: Lang, month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  if (lang !== "ru") return `${y}-${lang === "uzc" ? "йил" : "yil"} ${inScript(lang, MONTHS.uz[m - 1]!)}`;
  return `${MONTHS.ru[m - 1]!.replace(/та$/, "т").replace(/[ая]$/, (x) => (m === 5 ? "й" : x === "я" ? "ь" : ""))} ${y}`;
}
/** O'zgarish belgisi bilan: "+3,3%", "−0,3%". */
export const signed = (bp: number) => `${bp > 0 ? "+" : bp < 0 ? "\u2212" : ""}${pct(Math.abs(bp))}`;
/** Toshkent vaqti bilan: "19-dekabr, 14:30" */
export function momentName(lang: Lang, iso: string): string {
  const local = new Date(new Date(iso).getTime() + 5 * 3_600_000).toISOString();
  return `${dayName(lang, local)}, ${local.slice(11, 16)}`;
}

export interface Translator {
  (key: MessageKey, vars?: Vars): string;
  lang: Lang;
  som(n: number): string;
}
export function translator(lang: Lang, dict: Messages): Translator {
  const t = ((key, vars) => (lang === "uzc" ? softenMonths(fill(dict[key], vars)) : fill(dict[key], vars))) as Translator;
  t.lang = lang;
  t.som = (n) => fill(dict.som, { n: num(n) }).replace(" ", NBSP);
  return t;
}
