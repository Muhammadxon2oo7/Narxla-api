import { memo } from "@/core/memo";
import { brandOf, codes } from "@/core/same";
import { kindName, SHOES } from "@/names/kinds";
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
const ADJECTIVE = /(?:[ыио]й|[ая]я|[ое]е|[ыи]е|ьи)$/;
/** So'zning o'zgarmaydigan qismi: "носки" va "носков", "ноутбук" va "ноутбука". */
export function root(w: string): string {
  if (w.length > 5 && ADJECTIVE.test(w)) return w.slice(0, -2);
  return w.length > 3 && /[аеиоуыьэюя]$/.test(w) ? w.slice(0, -1) : w;
}
export const alike = (a: string, b: string) => { const [x, y] = [root(a), root(b)]; return x === y || (x.startsWith(y) && x.length - y.length < 3) || (y.startsWith(x) && y.length - x.length < 3); };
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
export const readKind = memo((name: string): Read => {
  const words: string[] = (name.toLowerCase().match(/[а-яё]+|[a-z]+\d*/g) ?? [] as string[]).map((w: string) => TWINS[w] ?? w);
  const at = words.indexOf("для");
  // "Для" dan keyingisi tovar emas, uning o'rni: "крючок для полотенец" sochiq emas.
  const own = at < 0 ? words : words.slice(0, at);
  const telling = (w: string) => /^[а-яё]{3,}$/.test(w) && kindStems(w).length > 0;
  const head = own.find((w) => telling(w) && !ADJECTIVE.test(w)) ?? own.find(telling) ?? null;
  const aim = at < 0 ? null : (words.slice(at + 1, at + 4).find((w) => telling(w) && !/^(?:дом|кухн|улиц|повсед|спорт|прогул|путеш)/.test(w)) ?? null);
  return { head, more: own.filter((w) => w !== head && telling(w)), aim, latin: [...new Set(words.filter((w) => /^[a-z]{3,}/.test(w)))] };
});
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
/** Bitta tovarning do'konlarda uchraydigan boshqa nomlari. */
export const SAME_AS: Record<string, string[]> = { леггинсы: ["лосины", "легинсы"], бутсы: ["сороконожки"], тапочки: ["шлепанцы", "шлёпанцы", "сланцы"], угги: ["uggi", "ugg"], духи: ["парфюм", "парфюмерная"], кисти: ["кисть", "кистей"], чехол: ["чехлы"], носки: ["носков", "носочки"], соковыжималка: ["пресс"], шарф: ["палантин"] };
/** Nima uchun ekani tovarning o'zini boshqa qiladi: noutbuk sumkasi va ayollar sumkasi, tovon patchi va kiprik patchi. */
const THING = /^(?:ноутбук|макбук|инструмент|телефон|смартфон|планшет|мыш|бров|пят|лиц|глаз|рук|ног|ресниц|волос|автомоб|авто|машин|собак|кошек|животн|обув|ванн|велосип|мебел|окон|посуд|одежд|камер|бумаг)/;
/** Bu so'zning o'zi tovarni bildirmaydi: "щетка" metall uchun ham, makiyaj uchun ham. Aniqlovchisi mos kelishi kerak. */
const WIDE = /^(?:машин|щетк|щётк|паст|ламп|плит|бель|аккумулятор|печ|карт|стекл|камер|приставк|патч|коврик|крем|фильтр|набор|маск|масл|гель|краск|органайзер|контейнер|короб|корзин|час|очистител|бутылк|фильтр)/;
const SIDE = /^(?:женск|мужск|детск|спортив|школьн|хлопков|многоразов)/;
/** Kim uchun ekani yozilmasa ham ma'lum bo'lgan kiyimlar. */
const OWN_SIDE = /^(?:колготк|леггинс|балетк|туфл|юбк|плать|блуз|носк|шарф|платок|босонож|угги|лофер|мокасин|помад|тушь|колье|серьг)/;
/** Bir marta ishlatiladigani ham, ko'p martaligi ham bor tovarlar. Qahvaning o'zi ham "filtr" deb yoziladi. */
const ONCE = /^(?:фильтр|подгузник|маск|салфетк|пакет)/;
const words = (s: string): string[] => s.toLowerCase().match(/[а-яё]+|[a-z]+/g) ?? [];
/** "Для" dan keyingi uchta so'z, vergulgacha: nima uchun ekani. */
const aimsOf = (s: string) => s.split(/[,.;:|()]/).flatMap((part) => { const w = words(part); return w.flatMap((x, i) => (x === "для" ? w.slice(i + 1, i + 4) : [])); });
/**
 * Nomi boshqa tovarniki ekanini aytib turibdimi? Ikkala yo'l bilan topilgan o'xshash ham shu savoldan o'tadi.
 * `sure`: nomidan qidirib topilgan. Uzumning o'z bo'limidan topilganida bo'lim ham guvoh, shuning uchun yozilmagani xato sanalmaydi.
 */
export function unlike(title: string, other: { title: string; category: string | null }, sure: boolean): boolean {
  const kind = kindName(title);
  if (!kind) return false;
  const a = readKind(kind), ru = kindName(other.title) ?? other.title, theirs = words(ru);
  if (!a.head) return false;
  const [mine, aims] = [aimsOf(kind).filter((w) => THING.test(w)), aimsOf(ru)];
  const outside = theirs.filter((w, i) => !theirs.slice(Math.max(0, i - 2), i).includes("для"));
  const names = [a.head, ...(SAME_AS[a.head] ?? [])];
  if (a.head === "обувь" ? !outside.some((w) => SHOES.test(w)) : a.head !== "посуда" && !outside.some((w) => names.some((n) => alike(n, w)) || names.includes(TWINS[w] ?? w))) return true;
  const things = aims.filter((w) => THING.test(w));
  if (mine.length > 0 ? things.length > 0 && !things.some((w) => mine.some((m) => alike(m, w))) : things.length > 0 && !things.some((w) => a.more.some((m) => alike(m, w)))) return true;
  if (ONCE.test(a.head) && (/многоразов/.test(kind) !== /многоразов/i.test(ru) || /молот|арабик|зернов/i.test(ru))) return true;
  const own = who(slugWords(kind)), named = who(slugWords(ru)), them = named.size > 0 ? named : who(slugWords(other.category ?? ""));
  if (own.size > 0 && them.size > 0 && ![...own].some((x) => them.has(x))) return true;
  if (!sure) return false;
  // Nomidan topilganida yozilmagani ham shubha: kim uchun va nima uchun ekani ikkalasida ham aytilgan bo'lishi kerak.
  if (them.has("bola") !== own.has("bola") || (mine.length > 0 && things.length === 0)) return true;
  if (own.size > 0 && them.size === 0 && !OWN_SIDE.test(a.head)) return true;
  const telling = a.more.filter((w) => !SIDE.test(w));
  return mine.length === 0 && WIDE.test(a.head) && !telling.some((m) => theirs.some((w) => alike(m, w)));
}
/** Narxini modeli hal qiladigan tovar: boshqa modelining narxi bunga o'lchov emas. Telefon har doim shunday, boshqasi brendi va model belgisi yozilgan bo'lsa. */
export function modelled(title: string): boolean {
  const head = readKind(kindName(title) ?? "").head ?? "";
  return /^(?:смартфон|планшет|ноутбук|телевизор)/.test(head) || (brandOf(title) !== null && (codes(title).length > 0 || /^(?:монитор|принтер|камер|смарт|час|фитнес|браслет|наушник|колонк|приставк|видеорегистратор|роутер)/.test(head)));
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
  if (rivalClash(w1, slugWords(ru), other.category) || unlike(title, other, true)) return 0;
  if (a.aim && (!b.aim || !alike(a.aim, b.aim))) return 0;
  const shared = a.more.filter((w) => b.more.some((x) => alike(x, w))).length;
  const folk = [...who(w1)].some((x) => who(w2).has(x));
  return Math.min(100, 50 + (a.more.length > 0 ? Math.round((20 * shared) / a.more.length) : 10) + (folk ? 10 : 0) + (a.aim ? 10 : b.aim ? -10 : 0) + (branded ? 15 : 0));
}
