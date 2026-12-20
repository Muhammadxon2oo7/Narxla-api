import { memo } from "./memo";
import { searchLatin } from "@/i18n/script";

/** Ikki nom bitta tovar haqidami? Faqat aniq farq aytiladi: shubha bo'lmasa null, qarorni odam qiladi. */
export type Doubt = "model" | "size" | "accessory";

const ALIAS: Record<string, string> = {
  ayfon: "iphone", aifon: "iphone", samsng: "samsung", samsun: "samsung", redmy: "redmi", syaomi: "xiaomi", shaomi: "xiaomi", ksiaomi: "xiaomi",
  galaksi: "galaxy", aypods: "airpods", eyrpods: "airpods", makbuk: "macbook", aypad: "ipad", plyus: "plus", makc: "max", maks: "max",
};
const DEVICES = new Set(["iphone", "galaxy", "redmi", "poco", "airpods", "ipad", "macbook", "honor", "realme", "playstation"]);
const VARIANTS = new Set(["pro", "max", "plus", "ultra", "mini", "lite", "fe"]);
const ACCESSORY = /^(chehol|chehl|gilof|plyonk|plenk|remesh|nakley|zapchast|derjatel|derzhatel)/;
/** Birlik -> o'lchov turi va asosiy birlikdagi miqdori. */
const UNITS: [RegExp, string, number][] = [
  [/^(l|litr|litra|litrov|litrli|litrlik)$/, "hajm", 1_000], [/^ml$/, "hajm", 1],
  [/^(kg|kilo|kilogramm)$/, "vazn", 1_000], [/^(g|gr|gramm)$/, "vazn", 1],
  [/^(tb|terabayt)$/, "xotira", 1_000], [/^(gb|gigabayt)$/, "xotira", 1],
  [/^(sm|cm|santimetr)$/, "uzunlik", 10], [/^(mm|millimetr)$/, "uzunlik", 1],
  [/^(dona|donali|donalik|talik|sht|shtuk|shtuki|predmetov|kishilik)$/, "soni", 1],
];

interface Seen { words: string[]; sizes: Map<string, Set<number>>; models: Map<string, Set<string>> }

const spell = (w: string) => {
  // x va kh bitta tovush: chexol, чехол va chekhol bir so'z bo'lib qoladi.
  const plain = ALIAS[w] ?? w;
  return DEVICES.has(plain) || VARIANTS.has(plain) ? plain : plain.replaceAll("shch", "sh").replaceAll("kh", "h").replace(/x(?=[aeiou])/g, "h");
};

export function words(title: string): string[] {
  return (searchLatin(title)
    .replace(/(\d)\s*\+/g, "$1 plus ")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/promax/g, "pro max")
    .match(/\d+(?:\.\d+)?|\p{L}+/gu) ?? []).map(spell);
}

/** "1 5 l": oldingi bitta raqam butun qismi bo'lishi mumkin. "13 128 gb"da esa 13 model raqami. */
const split = (before: string | undefined, last: string) => before !== undefined && /^\d$/.test(before) && /^\d{1,2}$/.test(last);
const isNumber = (w: string | undefined) => w !== undefined && /^\d/.test(w);
/** Havolada vergul yo'qoladi: "1 5 l" ham 1,5 litr, ham 5 litr bo'lishi mumkin, "05 l" esa yarim litr. */
function amounts(list: string[], unitAt: number, decimal: boolean): number[] {
  const last = list[unitAt - 1]!;
  const out = [Number(last)];
  if (/^0\d+$/.test(last)) out.push(Number(`0.${last.slice(1)}`));
  if (decimal) out.push(Number(`${list[unitAt - 2]}.${last}`));
  return out;
}

const look = memo((title: string): Seen => {
  const list = words(title);
  const sizes: Seen["sizes"] = new Map();
  const models: Seen["models"] = new Map();
  const used = new Set<number>();
  const put = <T,>(map: Map<string, Set<T>>, key: string, ...values: T[]) => map.set(key, new Set([...(map.get(key) ?? []), ...values]));
  list.forEach((w, i) => {
    const unit = isNumber(list[i - 1]) ? UNITS.find(([re]) => re.test(w)) : undefined;
    if (!unit) return;
    const decimal = unit[1] !== "xotira" && split(list[i - 2], list[i - 1]!);
    put(sizes, unit[1], ...amounts(list, i, decimal).map((n) => Math.round(n * unit[2])));
    used.add(i - 1);
    if (decimal) used.add(i - 2);
  });
  list.forEach((w, i) => {
    if (!isNumber(w) || used.has(i) || isNumber(list[i - 1]) || i === 0) return;
    // "galaxy a15", "galaxy a 15", "redmi note 13": bir harfli qator ham model nomiga kiradi.
    const letter = /^[a-z]$/.test(list[i - 1]!) && i > 1;
    put(models, list[i - 1 - Number(letter)]!, letter ? `${list[i - 1]}${w}` : w);
  });
  return { words: list, sizes, models };
});

const apart = <T,>(a: Set<T>, b: Set<T>) => ![...a].some((x) => b.has(x));
const same = (a: string, b: string) => {
  if (a === b) return true;
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n >= 4 && n >= Math.max(a.length, b.length) - 3;
};
const overlap = (a: string[], b: string[]) => a.filter((x) => x.length > 2 && !isNumber(x) && b.some((y) => same(x, y))).length;

/** "noutbuk uchun sumka", "sumka dlya noutbuka": nomdagi tovar emas, unga mos narsa. */
function isFor(list: string[], other: string[]): boolean {
  const uz = list.indexOf("uchun");
  const ru = list.indexOf("dlya");
  const [target, thing] = uz > 0 ? [list.slice(0, uz), list.slice(uz + 1)] : ru > 0 ? [list.slice(ru + 1), list.slice(0, ru)] : [[], list];
  return overlap(target, other) > 0 && thing.length > 0 && overlap(thing, other) === 0;
}
const isAccessory = (s: Seen, other: Seen) => s.words.some((w) => ACCESSORY.test(w)) || isFor(s.words, other.words);

export function doubt(own: string, rival: string): Doubt | null {
  const [a, b] = [look(own), look(rival)];
  if (isAccessory(a, b) !== isAccessory(b, a)) return "accessory";
  const shared = [...a.models.keys()].filter((k) => b.models.has(k));
  if (shared.some((k) => apart(a.models.get(k)!, b.models.get(k)!))) return "model";
  const device = shared.length > 0 || a.words.some((w) => DEVICES.has(w) && b.words.includes(w));
  const variant = (s: Seen) => [...new Set(s.words.filter((w) => VARIANTS.has(w)))].sort().join(" ");
  if (device && variant(a) !== variant(b)) return "model";
  for (const [kind, mine] of a.sizes) {
    const theirs = b.sizes.get(kind);
    if (!theirs) continue;
    // "8 GB / 256 GB": tezkor xotira emas, katta son solishtiriladi.
    if (kind === "xotira" ? Math.max(...mine) !== Math.max(...theirs) : apart(mine, theirs)) return "size";
  }
  return null;
}

/** Nomlar qanchalik yaqin: tanlash ro'yxatini tartiblash uchun. Farqi aniq tovar pastga tushadi. */
export function closeness(own: string, rival: string): number {
  const [a, b] = [words(own), words(rival)];
  const score = overlap(a, b);
  return score > 0 && doubt(own, rival) ? score - 0.5 : score;
}

const FAR = 3;
/** Uch baravardan ko'p farq odatda ortiqcha yoki kam yozilgan nol. */
export const isFarPrice = (own: number, rival: number) => own > 0 && (rival * FAR < own || rival > own * FAR);

export interface Spread { low: number; high: number; middle: number; used: number[]; odd: number[] }
const ENOUGH = 5;
/** Bir nechta narxning o'rtasi. Beshta va undan ko'p bo'lsa, qolganidan juda uzog'i chiqarib tashlanadi. */
export function spread(prices: number[]): Spread | null {
  const sorted = prices.filter((p) => p > 0).sort((x, y) => x - y);
  if (sorted.length === 0) return null;
  const mid = (l: number[]) => (l[(l.length - 1) >> 1]! + l[l.length >> 1]!) / 2;
  const centre = Math.log(mid(sorted));
  const off = (p: number) => Math.abs(Math.log(p) - centre);
  // Narx ko'paytma bo'yicha farq qiladi, shuning uchun masofa logarifmda. Ikki baravargacha farq doim oddiy.
  const limit = Math.max(Math.LN2, 4.5 * mid(sorted.map(off).sort((x, y) => x - y)));
  const fits = (p: number) => sorted.length < ENOUGH || off(p) <= limit + 1e-9;
  const used = sorted.filter(fits);
  return { low: used[0]!, high: used.at(-1)!, middle: Math.round(mid(used) / 100) * 100 || used[0]!, used, odd: sorted.filter((p) => !fits(p)) };
}
