import { searchLatin } from "@/i18n/script";
import { categories, category, type Category } from "./index";
import { PINS } from "./popular";
import { PHRASES, WORDS } from "./words";

const SUFFIXES = [
  "larining", "larini", "lariga", "laridan", "larida", "larning", "larni", "larga", "lardan", "larda", "lari", "lar",
  "ining", "ini", "iga", "idan", "ida", "ning", "cha", "chasi", "ni", "ga", "dan", "da", "si", "i",
];

/** "koylagi" -> "koylak", "sochiqlar" -> "sochiq". */
function uzbekRoot(word: string): string | null {
  if (WORDS[word]) return word;
  for (const s of SUFFIXES) {
    if (!word.endsWith(s) || word.length - s.length < 2) continue;
    const stem = word.slice(0, -s.length);
    if (WORDS[stem]) return stem;
    // k -> g, q -> g' almashishi: ko'ylak + i = ko'ylagi, yostiq + i = yostig'i
    if (stem.endsWith("g")) {
      for (const end of ["k", "q"]) if (WORDS[stem.slice(0, -1) + end]) return stem.slice(0, -1) + end;
    }
  }
  return null;
}

function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1);
}

const rusStem = (w: string) => (w.length > 6 ? w.slice(0, -2) : w.length > 3 ? w.slice(0, -1) : w);

/** Bir xil moslikda kundalik tovar toifasi maxsus toifadan oldin chiqadi. */
const SPECIAL: [RegExp, number][] = [
  [/^(Зоотовары|Животные)$/, 5],
  [/^(Строительство и ремонт|Автотовары|Канцтовары)$/, 3],
  [/^(Спорт и отдых|Дача, сад и огород|Туризм, рыбалка и охота|Книги|Хобби и творчество)$/, 2],
  [/беременных|больших размеров|Спортивная одежда|Горнолыжные|Корейская|Запчасти|техники$/, 2],
  [/Головные уборы/, 0.5],
];
const specialPenalty = (path: string[]) =>
  SPECIAL.reduce((s, [re, cost]) => s + (path.some((p) => re.test(p)) ? cost : 0), 0);

/** So'rovdagi har bir so'z uchun izlanadigan ruscha o'zaklar. */
function parse(query: string): { stems: string[][]; roots: Set<string> } {
  const latin = PHRASES.reduce((q, [re, to]) => q.replace(re, to), searchLatin(query));
  const original = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const isRussian = /[а-яё]/i.test(query) && !/[ўқғҳ]/i.test(query);
  const out: string[][] = [];
  const roots = new Set<string>();
  for (const word of latin.match(/[\p{L}\p{N}]+/gu) ?? []) {
    const root = uzbekRoot(word) ?? Object.keys(WORDS).find((k) => near(word, k));
    if (!root) continue;
    roots.add(root);
    out.push(WORDS[root]!);
  }
  if (isRussian) for (const w of original) if (w.length > 2) out.push([rusStem(w.replaceAll("ё", "е"))]);
  if (out.length === 0) for (const w of original) if (w.length > 2) out.push([w]);
  return { stems: out, roots };
}

interface Indexed {
  category: Category;
  leaf: string[];
  parents: string[];
  penalty: number;
}
let index: { day: Category[]; rows: Indexed[] } | null = null;
const tokens = (s: string) => s.toLowerCase().replaceAll("ё", "е").match(/[\p{L}\p{N}]+/gu) ?? [];

function rows(): Indexed[] {
  const list = categories();
  if (!index || index.day.length !== list.length || index.day[0] !== list[0]) {
    index = {
      day: list,
      rows: list.map((c) => ({ category: c, leaf: tokens(c.path.at(-1)!), parents: c.path.slice(0, -1).flatMap(tokens), penalty: specialPenalty(c.path) })),
    };
  }
  return index.rows;
}

/** Eng mos toifalar, yaxshisi tepada. */
export function searchCategories(query: string, limit = 8): Category[] {
  const { stems: wanted, roots } = parse(query.slice(0, 120));
  if (wanted.length === 0) return [];
  const scored: { c: Category; score: number }[] = [];
  for (const row of rows()) {
    let score = 0;
    let hit = 0;
    for (const alternatives of wanted) {
      let best = 0;
      alternatives.forEach((stem, n) => {
        const weight = n === 0 ? 1 : 0.8;
        const at = row.leaf.findIndex((t) => t.startsWith(stem));
        // "термос" so'rovi "термосумки"ga emas, "термосы"ga yaqin: ortiqcha harf uchun ball kamayadi.
        const extra = at < 0 ? 0 : Math.max(0, row.leaf[at]!.length - stem.length - 1) * 0.5;
        if (at === 0) best = Math.max(best, (10 - Math.min(5, extra)) * weight);
        else if (at > 0) best = Math.max(best, (6 - Math.min(3, extra)) * weight);
        else if (row.parents.some((t) => t.startsWith(stem))) best = Math.max(best, 4 * weight);
      });
      if (best > 0) hit++;
      score += best;
    }
    if (hit === 0) continue;
    // Hamma so'z topilgan toifa doim ustun; qisqa nom aniqroq hisoblanadi.
    score += hit * 8 - row.leaf.length * 0.6 - row.parents.length * 0.1 - row.penalty;
    scored.push({ c: row.category, score });
  }
  scored.sort((a, b) => b.score - a.score || a.c.id - b.c.id);
  const pinned = PINS.find(([need]) => need.every((r) => roots.has(r)))?.[1] ?? [];
  const first = pinned.map((id) => category(id)).filter((c): c is Category => c !== null);
  return [...first, ...scored.map((s) => s.c).filter((c) => !pinned.includes(c.id))].slice(0, limit);
}
