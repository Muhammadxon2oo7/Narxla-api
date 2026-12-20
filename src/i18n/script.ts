import { memo } from "@/core/memo";
/** O'zbek lotin yozuvini kirillga va kirillni lotinga o'giradi. */

const APOSTROPHES = /[\u02BB\u02BC\u2018\u2019\u0060\u00B4']/g;

const PAIRS: [string, string][] = [
  ["sh", "ш"], ["ch", "ч"], ["ya", "я"], ["yo", "ё"], ["yu", "ю"], ["ye", "е"],
  ["o\u02BB", "ў"], ["g\u02BB", "ғ"],
  ["a", "а"], ["b", "б"], ["d", "д"], ["e", "е"], ["f", "ф"], ["g", "г"], ["h", "ҳ"], ["i", "и"], ["j", "ж"],
  ["k", "к"], ["l", "л"], ["m", "м"], ["n", "н"], ["o", "о"], ["p", "п"], ["q", "қ"], ["r", "р"], ["s", "с"],
  ["t", "т"], ["u", "у"], ["v", "в"], ["x", "х"], ["y", "й"], ["z", "з"],
];
const DIGRAPH = new Map(PAIRS.filter(([l]) => l.length === 2));
const SINGLE = new Map(PAIRS.filter(([l]) => l.length === 1));

/** Harfma-harf qoida bermaydigan so'zlar: e, ц, ь va atoqli nomlar. Kalit kichik harfda, tutuq U+02BC. */
const EXCEPTIONS: Record<string, string> = {
  sentabr: "сентябрь", oktabr: "октябрь", noyabr: "ноябрь", dekabr: "декабрь", yanvar: "январь", fevral: "февраль",
  aprel: "апрель", iyun: "июнь", iyul: "июль",
};
/** Qo'shimcha olsa ham o'zagi shunday yoziladigan so'zlar. "ts" odatda "тс": sotsangiz, qaytsa. */
const STEMS: [string, string][] = [
  ["aksiya", "акция"], ["komissiya", "комиссия"], ["konsert", "концерт"], ["kompyuter", "компьютер"], ["kalkulyator", "калькулятор"], ["akkumulyator", "аккумулятор"],
  ["ventilyatsiya", "вентиляция"], ["reabilitatsiya", "реабилитация"], ["mototsikl", "мотоцикл"], ["kanselyariya", "канцелярия"], ["manikyur", "маникюр"], ["pedikyur", "педикюр"], ["trenajyor", "тренажёр"],
];
/** Tarjima qilinmaydigan nomlar. */
const KEEP = new Set(["uzum", "market", "telegram", "fbo", "fbs", "dbs", "csv", "excel", "pdf", "api", "openapi", "id", "yandex", "wildberries", "ozon", "olx", "birbir"]);

const isUpper = (s: string) => s !== s.toLowerCase() && s === s.toUpperCase();

function wordToCyrillic(word: string): string {
  const lower = word.toLowerCase();
  // "Narxla" mahsulot nomi, u lotinda qoladi.
  // "Uzum Market" nom, "market" esa oddiy so'z.
  if ((KEEP.has(lower) && word !== "market") || word === "Narxla") return word;
  // Lotincha nomga o'zbekcha qo'shimcha: "Uzumning" -> "Uzumнинг". "Narxlar" esa nom emas, "narx" so'zining ko'pligi.
  const brand = /^(Uzum|Telegram|Narxla(?!r)|Yandex|Wildberries|Ozon)([a-z\u02BB]+)$/.exec(word);
  if (brand) return brand[1]! + wordToCyrillic(brand[2]!);
  const stem = STEMS.find(([l]) => lower.startsWith(l));
  if (stem) return stem[1].replace(/^./, (c) => (isUpper(word[0]!) ? c.toUpperCase() : c)) + wordToCyrillic(word.slice(stem[0].length));
  const exception = EXCEPTIONS[lower];
  const allUpper = word.length > 1 && isUpper(word);
  if (exception) return allUpper ? exception.toUpperCase() : /^[A-Z]/.test(word) ? exception[0]!.toUpperCase() + exception.slice(1) : exception;
  let out = "";
  for (let i = 0; i < word.length; ) {
    const ch = word[i]!;
    if (ch === "\u02BC") {
      // "s'h" kabi ajratuvchi tutuq belgisi undoshlar orasida yozilmaydi.
      out += /s/i.test(word[i - 1] ?? "") && /h/i.test(word[i + 1] ?? "") ? "" : "ъ";
      i += 1;
      continue;
    }
    const two = word.slice(i, i + 2);
    // "yo\u02BB" = й + ў, "ё" emas.
    const splitsO = /^yo$/i.test(two) && word[i + 2] === "\u02BB";
    const pair = splitsO ? undefined : DIGRAPH.get(two.toLowerCase());
    if (pair) {
      out += isUpper(two[0]!) ? pair.toUpperCase() : pair;
      i += 2;
      continue;
    }
    const one = ch.toLowerCase();
    let c = SINGLE.get(one) ?? ch;
    const prev = lower[i - 1];
    if (one === "e" && (prev === undefined || /[aeiou\u02BB]/.test(prev))) c = "э";
    out += c !== ch && isUpper(ch) ? c.toUpperCase() : c;
    i += 1;
  }
  return out;
}

/** Lotin matnini kirillga o'giradi. {o'zgaruvchi}, havola va buyruqlarga tegmaydi. */
export function toCyrillic(text: string): string {
  return text
    .split(/(\{[^}]*\}|https?:\/\/\S+|@\w+|\/[a-z]\w*)/g)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(/[A-Za-z\u02BB\u02BC]+/g, wordToCyrillic)))
    .join("");
}

/** Qo'shimcha oldida oy nomining ь si tushadi: "октябрь" + "дан" -> "октябрдан". */
export const softenMonths = (text: string) => text.replace(/([а-я]{2,}[рлн])ь(?=(?:дан|да|гача|га)(?![а-яёўқғҳ]))/gu, "$1");

const CYR: Record<string, string> = {
  ...Object.fromEntries(PAIRS.map(([l, c]) => [c, l])),
  е: "e", э: "e", ъ: "", ь: "", ы: "i", щ: "sh", ц: "s",
};
/** Qidiruv uchun: har qanday yozuvni tutuqsiz kichik lotinga keltiradi. */
export const searchLatin = memo((text: string): string => {
  return text
    .toLowerCase()
    .replace(/[а-яёўқғҳ]/g, (c) => CYR[c] ?? c)
    .replace(APOSTROPHES, "");
});
