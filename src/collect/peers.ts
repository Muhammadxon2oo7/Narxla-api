/**
 * Brendsiz tovarning o'xshashlari: sharf, paypoq, kofe filtri. Ularda model belgisi yo'q, shuning uchun "aynan shu tovar" deb bo'lmaydi.
 * Asos ikkita va ikkalasi ham marketning o'zidan: bir xil bo'limda turishi va nomidagi tur so'zi bir xil bo'lishi.
 */
const LETTER: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "j", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u",
  ф: "f", х: "kh", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};
/** Ruscha nom marketning manzillaridagi yozuvda: "Женский шарф" va "zhenskij-sharf" bitta so'zlar. */
export const slugWords = (title: string): string[] => [...title.toLowerCase()].map((c) => LETTER[c] ?? c).join("").match(/[a-z]+|\d+/g) ?? [];
/** Qo'shimchasiz o'zak: "sumka", "sumki" va "sumku" bitta so'z. */
const stem = (w: string) => (w.length <= 4 ? w : w.slice(0, Math.min(7, Math.max(4, w.length - (w.length > 7 ? 3 : 2)))));

/** Kim uchun ekani tur emas, lekin boshqa odam uchun bo'lsa, tovar ham boshqa. */
const WHO: [RegExp, string][] = [[/^zhen|^[jz]ens[kc]|^devush|^dam/, "ayol"], [/^muzh|^muj[sc]|^muz(?:sk|ch)/, "erkak"], [/^det|^malch|^devoch|^malysh|^podrost|^novorozh/, "bola"]];
export const who = (list: string[]) => new Set(list.flatMap((w) => WHO.find(([re]) => re.test(w))?.[1] ?? []));
/** Hamma tovarga yoziladigan gaplar: turini bildirmaydi. */
const PLAIN = new RegExp(
  "^(?:dlya|iz|na|so?|bez|ot|do|po|pod|i|v|vo|ili|sht|shtuk\\w*|par|pary|cvet\\w*|razmer\\w*|novyj|novaya|novye|novoe|novink\\w*|model\\w*|modn\\w*|stiln\\w*|krasiv\\w*|kachestv\\w*|udobn\\w*|lyogk\\w*|legk\\w*|myagk\\w*|tepl\\w*|tyopl\\w*|prochn\\w*|elegant\\w*|premium\\w*|lyuks\\w*|luxury|sovremen\\w*|klassich\\w*|universal\\w*|povsednev\\w*|bolsh\\w*|malen\\w*|mini|ochen|ves\\w*|osen\\w*|zimn\\w*|letn\\w*|let[oaeu]m?|zim\\w?|chyorn\\w*|chern\\w*|bel\\w{2,3}|krasn\\w*|rozov\\w*|sin\\w{2}|ser\\w{2}|bezhev\\w*|korichn\\w*|zelyon\\w*|zelen\\w*|goluby?\\w*|odnoton\\w*|nabor\\w*|komplekt\\w*|podar\\w*|original\\w*|uzbekistan|turciya|kitaj|koreya|zhen\\w*|muzh\\w*|det\\w*|malch\\w*|devoch\\w*|devush\\w*|podrost\\w*|vzrosl\\w*|shkol\\w*|uniseks|kazhd\\w*|iskusstv\\w*|natural\\w*|effektiv\\w*|mnogorazov\\w*|raznocvet\\w*|upakov\\w*|bezopas\\w*|sredstv\\w*|protiv|dlin\\w*|korotk\\w*|vodonepr\\w*|stil|tovar\\w*)$",
);
/** Tovar turini bildiradigan o'zaklar, nomdagi tartibda. */
export const kindStems = (title: string): string[] => [...new Set(slugWords(title).filter((w) => /^[a-z]{3,}$/.test(w) && !PLAIN.test(w)).map(stem))];

/** "Для обуви", "для ноутбука": nima uchun ekani. Odam uchun yozilgani bunga kirmaydi. */
function purpose(list: string[]): string | null {
  const at = list.indexOf("dlya");
  const w = at < 0 ? undefined : list.slice(at + 1, at + 4).find((x) => /^[a-z]{3,}$/.test(x) && !PLAIN.test(x));
  return w ? stem(w) : null;
}
/** "Для" dan keyingi so'zlar: tovarning o'zi emas, qayerda ishlatilishi. "Халат для ванной" va "Полотенце для ванной" boshqa tovarlar. */
const aims = (list: string[]) => new Set(list.flatMap((w, i) => (w === "dlya" ? list.slice(i + 1, i + 5).map(stem) : [])));
/** Boshqa odam uchun yoki boshqa narsa uchun: nomidagi qolgan so'zlar mos kelsa ham, tovar boshqa. */
function clash(a: string[], b: string[], w1 = who(a), w2 = who(b)): boolean {
  const [p1, p2] = [purpose(a), purpose(b)];
  return (w1.size > 0 && w2.size > 0 && ![...w1].some((x) => w2.has(x))) || (p1 !== null && p2 !== null && p1 !== p2);
}
/** Nomi yoki bo'limi boshqa odamniki ekanini aytib turibdi. */
export const rivalClash = (own: string[], other: string[], category: string | null = null): boolean => { const named = who(other); return clash(own, other, who(own), named.size > 0 ? named : who(slugWords(category ?? ""))); };
/** Ranglari alohida yozilgan nomning umumiy qismi: "Шарф женский Синий" va "Шарф женский Белый" dan "Шарф женский". */
export function commonTitle(titles: string[]): string {
  const [a, ...others] = titles.map((x) => x.split(" "));
  let n = a?.length ?? 0;
  for (const b of others) { let i = 0; while (i < n && a![i] === b[i]) i++; n = i; }
  return (a ?? []).slice(0, Math.max(n, 2)).join(" ").replace(/[\s,.;:-]+$/, "");
}
const leaf = (category: string | null) => category?.split(" > ").at(-1)?.trim().toLowerCase() ?? null;
export interface Named { title: string; category: string | null }
/**
 * O'xshashlik, 0 dan 100 gacha. 0: boshqa tovar.
 * Bo'limi bir xil bo'lsa, bitta umumiy tur so'zi yetadi. Bo'limi boshqa bo'lsa, nomining boshidagi ikki so'z mos kelishi kerak:
 * sotuvchilar bir xil tovarni har xil bo'limga qo'yadi. Ball faqat tartib uchun, ekranda "aynan shu tovar" deyilmaydi.
 */
export function kinship(own: Named, other: Named): number {
  const [w1, w2] = [slugWords(own.title), slugWords(other.title)];
  // Nomida yozilmagan bo'lsa, kim uchun ekani bo'limidan bilinadi: "Обувь для мальчиков".
  const owner = (x: Named, w: string[]) => { const named = who(w); return named.size > 0 ? named : who(slugWords(x.category ?? "")); };
  if (clash(w1, w2, owner(own, w1), owner(other, w2))) return 0;
  const [k1, k2] = [kindStems(own.title), kindStems(other.title)];
  const shared = k1.filter((x) => k2.includes(x));
  const heads = k1.slice(0, 3).filter((x) => k2.slice(0, 4).includes(x));
  const [a, b] = [leaf(own.category), leaf(other.category)];
  const home = a !== null && a === b;
  const aim = purpose(w1);
  const [uses, itself] = [aims(w1), (x: string) => !uses.has(x)];
  if (k1.some(itself) && !shared.some(itself)) return 0;
  if (shared.length === 0 || (!home && (heads.length < 2 || (aim !== null && !k2.includes(aim))))) return 0;
  return Math.min(100, (heads.length > 0 ? 40 : 10) + Math.round((60 * shared.length) / Math.min(k1.length, k2.length, 4)) - (home ? 0 : 10));
}
/** Ro'yxatdan qidirish uchun so'rov: hali ochilmagan sahifaning faqat manzili ma'lum. */
export const kinQuery = (title: string): string | null => {
  const list = kindStems(title).slice(0, 6);
  return list.length > 0 ? list.map((s) => `"${s}"*`).join(" OR ") : null;
};
/** Sahifani ochishdan oldin manzilining o'zidan: nechta tur so'zi mos. Nom boshidagi so'z og'irroq. 0: ochilmaydi. */
export function promise(title: string, url: string): number {
  const [own, other] = [slugWords(title), url.match(/[a-z]+/g) ?? []];
  if (clash(own, other)) return 0;
  const hit = kindStems(title).slice(0, 6).map((s, i) => (other.some((w) => w.startsWith(s)) ? 1 / (1 + i / 2) : 0));
  const mine = who(own);
  const aim = purpose(own);
  return hit[0]! + (hit[1] ?? 0) > 0 ? hit.reduce((x, y) => x + y, 0) + ([...who(other)].some((w) => mine.has(w)) ? 0.5 : 0) + (aim !== null && other.some((w) => w.startsWith(aim)) ? 1 : 0) : 0;
}
