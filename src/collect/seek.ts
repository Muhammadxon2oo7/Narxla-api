import { brandOf } from "@/core/same";
import { kindName } from "@/names/kinds";
import { kindStems, rivalClash, slugWords, who } from "./peers";

/**
 * Sahifasi ma'lum bo'lmagan tovarning o'xshashlari: faqat nomidan, hamma do'konda.
 * Har do'kon ruscha so'zni o'zicha yozadi: "чайник" bittasida "chaynik", boshqasida "chajnik". Shuning uchun so'z hamma yozuvda qidiriladi.
 */
const WAYS: Record<string, string[]> = {
  а: ["a"], б: ["b"], в: ["v"], г: ["g"], д: ["d"], е: ["e"], ё: ["e", "yo"], ж: ["zh", "j"], з: ["z"], и: ["i"], й: ["y", "j", "i"], к: ["k"], л: ["l"], м: ["m"], н: ["n"], о: ["o"], п: ["p"], р: ["r"], с: ["s"], т: ["t"], у: ["u"],
  ф: ["f"], х: ["kh", "h", "x"], ц: ["ts", "c"], ч: ["ch"], ш: ["sh"], щ: ["shch", "sch", "sh"], ъ: [""], ы: ["y", "i"], ь: [""], э: ["e"], ю: ["yu", "iu"], я: ["ya", "ia"],
  // "платье": "plate", "platye" yoki "platie".
  Ё: ["e", "ye", "ie"],
};
/** Belgisi tushib qolgan yozuv: "sarf", "cainik". Faqat shunday yozadigan do'konda qidiriladi, boshqasida bu boshqa so'z. */
const BARE: Record<string, string[]> = { ж: ["z"], ч: ["c"], ш: ["s"], щ: ["sc", "s"] };
const ADJECTIVE = /(?:[ыио]й|[ая]я|[ое]е|[ыи]е)$/;
/** So'zning o'zgarmaydigan qismi: "носки" va "носков", "ноутбук" va "ноутбука". */
export function root(w: string): string {
  if (w.length > 5 && ADJECTIVE.test(w)) return w.slice(0, -2);
  return w.length > 3 && /[аеиоуыьэюя]$/.test(w) ? w.slice(0, -1) : w;
}
const alike = (a: string, b: string) => { const [x, y] = [root(a), root(b)]; return x === y || (x.startsWith(y) && x.length - y.length < 3) || (y.startsWith(x) && y.length - x.length < 3); };
/** So'z o'zagining hamma yozuvi, eng ko'pi 24 ta. */
export function spellings(word: string, bare = false): string[] {
  let out = [""];
  const w = word.toLowerCase();
  for (const c of w.endsWith("ье") ? w.replace(/ье$/, "Ё") : root(w)) out = out.flatMap((s) => [...(WAYS[c] ?? [c]), ...((bare && BARE[c]) || [])].map((x) => s + x)).slice(0, 24);
  return [...new Set(out)].filter((s) => s.length > 2);
}
const TWINS: Record<string, string> = { телефон: "смартфон", электрочайник: "чайник", кошелёк: "кошелек" };
/** Bitta tovarning ikki nomi ham qidiriladi: "чайник" va "электрочайник". */
const named = (head: string) => [head, ...Object.keys(TWINS).filter((w) => TWINS[w] === head)];
interface Read { head: string | null; more: string[]; aim: string | null; latin: string[] }
/** Nomdagi so'zlar: tur nomi, qolgan belgilari va nima uchun ekani. */
export function readKind(name: string): Read {
  const words: string[] = (name.toLowerCase().match(/[а-яё]+|[a-z]+\d*/g) ?? [] as string[]).map((w: string) => TWINS[w] ?? w);
  const at = words.indexOf("для");
  // "Для" dan keyingisi tovar emas, uning o'rni: "крючок для полотенец" sochiq emas.
  const own = at < 0 ? words : words.slice(0, at);
  const telling = (w: string) => /^[а-яё]{3,}$/.test(w) && kindStems(w).length > 0;
  const head = own.find((w) => telling(w) && !ADJECTIVE.test(w)) ?? own.find(telling) ?? null;
  const aim = at < 0 ? null : (words.slice(at + 1, at + 4).find((w) => telling(w) && !/^(?:дом|кухн|улиц|повсед|спорт|прогул|путеш)/.test(w)) ?? null);
  return { head, more: own.filter((w) => w !== head && telling(w)), aim, latin: [...new Set(words.filter((w) => /^[a-z]{3,}/.test(w)))] };
}
const any = (list: string[]) => list.map((s) => `"${s}"*`).join(" OR ");
/** Ro'yxatdan qidirish so'rovlari, aniqrog'i oldin. */
export function seekQueries(title: string, kind: string, bare = false): string[] {
  const { head, more, aim, latin } = readKind(kind);
  const brand = brandOf(title);
  if (!head) return brand && latin.length > 1 ? [latin.slice(0, 4).map((w) => `"${w}"*`).join(" AND ")] : [];
  const home = `(${any(named(head).flatMap((w) => spellings(w, bare)))})`;
  const extra = [...[...more, ...(aim ? [aim] : [])].flatMap((w) => spellings(w, bare)), ...(brand ? [brand] : [])];
  return [...(extra.length > 0 ? [`${home} AND (${any(extra)})`] : []), home];
}
const starts = (words: string[], of: string, bare: boolean) => { const all = spellings(of, bare); return words.findIndex((w) => all.some((s) => w.startsWith(s) && w.length - s.length < 5)); };

/** Sahifani ochishdan oldin manzilidagi so'zlardan umid. 0: ochilmaydi. */
export function seekHope(title: string, kind: string, slug: string, bare = false): number {
  const words: string[] = slug.match(/[a-z]+/g) ?? [];
  const { head, more, aim, latin } = readKind(kind);
  const brand = brandOf(title);
  const branded = brand !== null && words.includes(brand);
  if (!head) return branded && latin.filter((w) => words.includes(w)).length > 1 ? 1 : 0;
  const till = words.findIndex((w) => w === "dlya" || w === "dlia");
  const before = till < 0 ? words : words.slice(0, till);
  const at = Math.min(...named(head).map((w) => starts(before, w, bare)).map((i) => (i < 0 ? Infinity : i)));
  const own = slugWords(kind);
  if (at === Infinity || rivalClash(own, words)) return 0;
  const aimed = aim !== null && starts(words, aim, bare) >= 0;
  if (aim !== null && !aimed) return 0;
  const side = more.filter((w) => starts(words, w, bare) >= 0).length;
  const folk = [...who(own)].some((x) => who(words).has(x));
  return 2 / (1 + at / 3) + side * 0.6 + Number(aimed) + (branded ? 1 : 0) + (folk ? 0.6 : 0);
}
/** Ochilgan sahifa nomi bo'yicha o'xshashlik, 0 dan 100 gacha. 0: boshqa tovar. Ball faqat tartib uchun. */
export function seekNear(title: string, kind: string, other: { title: string; category: string | null }): number {
  // O'zbekcha yozilgan sahifa nomi ham shu tilga keltiriladi.
  const ru = kindName(other.title) ?? other.title;
  const [a, b] = [readKind(kind), readKind(ru)];
  const [mine, theirs] = [brandOf(title), brandOf(other.title)];
  const branded = mine !== null && mine === theirs;
  if (!a.head) return branded && a.latin.filter((w) => b.latin.includes(w)).length > 1 ? 60 : 0;
  // Bosh so'zi boshqa bo'lsa, tovar ham boshqa: "ручка для чемодана", "чехол смартфона".
  if (!b.head || !alike(a.head, b.head)) return 0;
  const [w1, w2] = [slugWords(kind), slugWords(`${ru} ${other.category ?? ""}`)];
  if (rivalClash(w1, slugWords(ru), other.category)) return 0;
  if (a.aim && (!b.aim || !alike(a.aim, b.aim))) return 0;
  const shared = a.more.filter((w) => b.more.some((x) => alike(x, w))).length;
  const folk = [...who(w1)].some((x) => who(w2).has(x));
  return Math.min(100, 50 + (a.more.length > 0 ? Math.round((20 * shared) / a.more.length) : 10) + (folk ? 10 : 0) + (a.aim ? 10 : b.aim ? -10 : 0) + (branded ? 15 : 0));
}
