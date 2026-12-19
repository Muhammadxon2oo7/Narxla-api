import { translator as make, uzbekMarks, type Lang, type Messages } from "./format";
import { ru } from "./ru";
import { toCyrillic } from "./script";
import { uz } from "./uz";

export * from "./format";

export const LANGS: { code: Lang; label: string; html: string }[] = [
  { code: "uz", label: "O\u02BBzbekcha", html: "uz-Latn" },
  { code: "uzc", label: "Ўзбекча", html: "uz-Cyrl" },
  { code: "ru", label: "Русский", html: "ru" },
];
export const isLang = (v: unknown): v is Lang => v === "uz" || v === "uzc" || v === "ru";

const map = (m: Record<string, string>, f: (s: string) => string) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, f(v)])) as Messages;
const latin = map(uz, uzbekMarks);
const DICTS: Record<Lang, Messages> = { uz: latin, uzc: map(latin, toCyrillic), ru };

export const messages = (lang: Lang): Messages => DICTS[lang];
export const translator = (lang: Lang) => make(lang, DICTS[lang]);
