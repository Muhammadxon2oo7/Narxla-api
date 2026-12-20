import { memo } from "./memo";
import { searchLatin } from "@/i18n/script";
import { doubt, words } from "./match";

/**
 * Do'kondagi taklif aynan shu tovarmi? 0 dan 100 gacha ishonch.
 * 80 va undan yuqori ball faqat nomdagi hamma model belgisi ("A16", "Note 14", "LBP6030B") mos kelganda beriladi:
 * umumiy nom ("ayollar ko'ylagi") hech qachon "aynan shu" bo'lmaydi. Aniqligi tests/gold da o'lchanadi.
 */
export const SAME = 80;
export const ALIKE = 60;

const UNIT = /^\d+(?:gb|tb|mb|ml|l|kg|g|gr|mm|sm|cm|m|w|vt|v|mah|hz|mp|k|dyum|inch|sht|dona|rpm|bar|d|in1|v1)$/;
/** Nomda bo'lsa ham tovarni ajratmaydigan so'zlar: turi, rangi, savdo gaplari. */
const COMMON = new Set(
  ("smartfon telefon noutbuk planshet televizor monitor naushniki naushnik quloqchin chasi smart soat umnye pilesos changyutgich holodilnik muzlatgich stiralnaya mashina kir yuvish mashinasi kondicioner konditsioner mikrovolnovaya mikrotolqinli pech pechka chaynik elektrochaynik choynak utyug dazmol blender mikser fen printer mfu lazernyy klaviatura mysh sichqoncha router kolonka portativnaya portativ kabel zaryadnoe ustroystvo adapter karta pamyati " +
  "besprovodnye besprovodnoy besprovodnaya simsiz wireless bluetooth wi fi wifi dlya uchun s so sumka ryukzak nabor toplam model original originalnyy yangi new novyy global version versiya eac eu sim dual esim nano ot do na iz i va bilan the with for and " +
  "chernyy chyornyy qora black belyy oq white siniy goluboy kok blue krasnyy qizil red zelenyy zelyonyy yashil green seryy kulrang gray grey silver serebristyy kumushrang zolotoy oltin gold rozovyy pushti pink fioletovyy binafsha purple violet " +
  "jeltyy sariq yellow orange oranjevyy midnight starlight titanium titan natural desert graphite cosmic space dark light sky navy mint cream beige bejevyy brown korichnevyy smartfoni telefoni televizori naushniklari gb gigabayt litr kg sm mm sht dona").split(" ").map((w) => words(w)[0] ?? w),
);
/** Bir xil raqamli, lekin boshqa tovar ekanini bildiradigan so'zlar: biri bor, ikkinchisida yo'q bo'lsa, bu aynan shu tovar emas. */
const KIND = new Set(["pro", "max", "plus", "ultra", "mini", "lite", "fe", "air", "se", "play", "active", "slim", "digital", "classic", "premium", "ceramic", "watch", "tab", "buds", "flip", "fold", "book", "music", "prodigy", "anc", "smart"]);
/** Asl tovar emas: narxini solishtirib bo'lmaydi. */
const FAKE = /\bcopy\b|\bkopiya|\breplik|\bnusxa/;
/** Qurilma turi: ikkalasi boshqa-boshqa bo'lsa, qolgan so'zlar mos kelsa ham tovar boshqa. */
const DEVICE = new Set(["iphone", "ipad", "macbook", "imac", "airpods", "playstation", "xbox"]);
/** Bu qatorlarda 4G va 5G alohida telefon. Qolganlari (S25, A36, X9d) faqat bitta turda chiqqan, ularda "5G" yozilmasligi farq emas. */
const TWIN = /\b(?:galaxy|samsung)\b.*\b(?:a(?:[01]\d|2[2-4]|3[23]|5[2-3])|m\d\d)\b|\b(?:redmi|poco m|honor x[5-8])/;
/** Qo'shimcha bilan sotiladigan to'plam narxi boshqa. */
const BUNDLE = /kartridj|komplekt|podarok|sovga/;
const BRANDS = new Set("samsung apple xiaomi honor huawei tecno infinix realme oppo vivo nokia jbl sony lg artel hisense tcl bosch philips braun tefal polaris karcher canon epson hp lenovo asus acer dell msi logitech kingston lexar seagate tp mercusys gorenje beko midea haier makita dewalt braun rowenta moulinex redmond scarlett panasonic toshiba sandisk anker baseus hoco hofmann avalon shivaki indesit ariston marshall garmin nintendo google motorola rapoo sjcam dyson roborock dreame amazfit casio jabra razer hyperx a4tech genius deerma ugreen remax borofone".split(" "));
/** Brendi yozilmasa ham bilinadigan qatorlar. */
const LINE: Record<string, RegExp> = { xiaomi: /\b(?:redmi|poco|mi)\b/, apple: /\b(?:iphone|ipad|airpods|macbook|imac)\b/, sony: /\bplaystation\b/, samsung: /\bgalaxy\b/ };

/** "VC18K5170HG/UZ", "SM-A165F": harf va raqam aralash belgi. O'lchovlar bunga kirmaydi. */
export const codes = memo((title: string): string[] => {
  const found = searchLatin(title).replace(/(?<=[a-z\d])[-/](?=[a-z\d])/g, "\u0001").match(/[a-z\d\u0001]+/g) ?? [];
  const out = new Set<string>();
  for (const raw of found) {
    const parts = raw.split("\u0001");
    const whole = parts.join("");
    for (const c of [whole, ...parts]) if (c.length >= 4 && c.length <= 24 && /[a-z]/.test(c) && /\d/.test(c) && !UNIT.test(c) && !/^\d+(?:gb|tb)\d*/.test(c) && !/^(?:\d+x)+\d+$/.test(c)) out.add(c);
  }
  return [...out];
});
const fits = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 6 && (a.startsWith(b) || b.startsWith(a)));

/** "8/256", "8GB+256GB": ikkalasi ham ma'lum bo'lsa, tezkor xotirasi ham mos kelishi kerak. */
const PAIR = /(^|[^\d.,])(\d{1,2})\s*(?:gb)?\s*[/+|x]\s*(\d{2,4})(?!\d)\s*(?:gb)?/;
const DISKS = [64, 128, 256, 512, 1_024, 2_048];
const bytes = (title: string) => searchLatin(title).replace(/gigabayt/g, "gb").replace(/(\d)\s*(?:tb|t\b)/g, (_, d) => `${Number(d) * 1_024}gb`);
const memory = memo((title: string): { ram: number | null; disk: number | null } => {
  const s = bytes(title);
  const pair = PAIR.exec(s);
  if (pair && DISKS.includes(Number(pair[3]))) return { ram: Number(pair[2]), disk: Number(pair[3]) };
  const all = [...s.matchAll(/(\d{1,4})\s*gb/g)].map(([, d]) => Number(d));
  const disk = all.filter((x) => x >= 32).sort((a, b) => b - a)[0] ?? null;
  return { ram: all.find((x) => x < 32) ?? null, disk };
});

interface Marks {
  /** "a16", "note14", "go4", "c6": nomi va raqami birga yozilgan belgi. */
  strong: Set<string>;
  /** Nomga bog'lanmagan son: "15", "55". */
  weak: Set<string>;
  /** Raqamdan keyin turgan yolg'iz harf: "WD 3 S". */
  tail: Set<string>;
}
const SIZE = /\d+(?:[.,]\d+)?\s*(?:gb|tb|mb|mah|mm|sm|cm|santimetr|ml|litr(?:a|ov|li)?|l|kg|gr?|vt|w|v|hz|gc|mp|dyum|inch|bar|rpm|sht|dona|ac)(?![a-z\d-])/g;
/** "Major V" va "Major 5" bitta model. Yolg'iz "x" rim raqami emas: "iPhone X", "Series X". */
const ROMAN: Record<string, string> = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9" };
const roman = (s: string) => s.replace(/(?<=\b[a-z]{3,} )(viii|vii|vi|v|iv|ix|iii|ii)(?![a-z\d-])/g, (r) => ROMAN[r]!);
/** "43A6Q": son bilan boshlangan model kodi. "4x100" va "3in1" kod emas. */
const CODED = /^\d+(?!x\d|in\d|v\d)[a-z]+\d+[a-z\d]*$/;
/** Rang nomi bo'lsa ham son oldida tovar nomining o'zi: "Space 2". */
const NAMED = new Set(["space", "light", "sky", "star"]);
const marks = memo((title: string): Marks => {
  let s = roman(bytes(title)).replace(PAIR, (all, before: string, _ram, disk) => (DISKS.includes(Number(disk)) ? `${before} ` : all));
  s = s.replace(/\b[a-z]-\d+\/[\d/]+/g, " ").replace(/\(?\bgen(?:eration)?\s*(\d)\)?/g, " $1 ").replace(/(\d)(?:nd|rd|th)\s+gen(?:eration)?/g, "$1").replace(SIZE, " ").replace(/\d+[.,]\d+\s*m\b/g, " ").replace(/\b[2-5]g\b/g, " ").replace(/\b20[12]\d\b/g, " ");
  const list = s.match(/\d+[.,]\d+|[a-z]+\d[a-z\d]*|\d+[a-z][a-z\d]*|\d+|[a-z]+/g) ?? [];
  const out: Marks = { strong: new Set(), weak: new Set(), tail: new Set() };
  const name = (w: string | undefined) => (w !== undefined && /^[a-z]+$/.test(w) && !COMMON.has(words(w)[0] ?? w) ? (words(w)[0] ?? w) : null);
  list.forEach((w, i) => {
    if (!/\d/.test(w)) return;
    if (/^[a-z]/.test(w)) {
      // "flip8" va "flip 8", "buds3" va "buds 3" bitta belgi.
      out.strong.add(w);
    } else {
      const before = NAMED.has(list[i - 1] ?? "") ? list[i - 1]! : name(list[i - 1]);
      // "455rwens": raqamdan keyingi uzun harflar rang yoki to'plam kodi, "14s" esa boshqa model.
      const plain = /^\d+(?=[a-z]{3,}\d*$)/.exec(w)?.[0] ?? w;
      if (CODED.test(w)) out.strong.add(w);
      else if (before) out.strong.add(before + plain);
      else out.weak.add(plain);
    }
    const next = list[i + 1];
    if (next && /^[a-z]$/.test(next)) out.tail.add(next);
  });
  return out;
});

const names = memo((title: string) => [...new Set(words(title).filter((w) => /^\p{L}{2,}$/u.test(w) && !COMMON.has(w)))]);
export const brandOf = memo((title: string): string | null => {
  const list = searchLatin(title).match(/[a-z]+/g) ?? [];
  return list.find((w) => BRANDS.has(w)) ?? Object.entries(LINE).find(([, re]) => re.test(list.join(" ")))?.[0] ?? null;
});
const uneven = <T,>(a: Set<T>, b: Set<T>) => [...a].some((x) => !b.has(x)) || [...b].some((x) => !a.has(x));
/** "Smart-soat" tovar turi, "X9c Smart" esa model. */
const kinds = memo((title: string) => new Set(words(searchLatin(title).replace(/\bsmart[- ]+(?=chas|soat|watch|band|braslet|telefon|tv)/g, "").replace(/(?<=[a-z])(?=\d)/g, " ")).flatMap((w) => (KIND.has(w) ? [w] : /^(?:chas[iy]|soat)/.test(w) ? ["watch"] : []))));

/** Bir xil o'lchovda boshqa son: "40mm" va "44mm", "7 kg" va "8 kg". Bir nomda bir nechta bo'lsa, xulosa qilinmaydi. */
const MEASURE = /(?<![a-z\d.,-])(\d+(?:[.,]\d+)?)\s*(mm|sm|cm|kg|ml|l|w|vt|mah)(?![a-z\d])/g;
const sizes = memo((title: string): Map<string, number | null> => {
  const out = new Map<string, number | null>();
  for (const [, n, u] of searchLatin(title).matchAll(MEASURE)) {
    const unit = u === "cm" ? "sm" : u === "vt" ? "w" : u!;
    const value = Number(n!.replace(",", "."));
    out.set(unit, out.has(unit) && out.get(unit) !== value ? null : value);
  }
  return out;
});
const otherSize = (a: string, b: string) => {
  const theirs = sizes(b);
  return [...sizes(a)].some(([u, v]) => v !== null && theirs.get(u) != null && Math.abs(v - theirs.get(u)!) > v * 0.03);
};

/** "Pro+" va "Pro Plus" bitta model, "Pro" esa boshqa. */
const spelled = (title: string) => title.replace(/(?<=[\p{L}\d])\+(?=$|[\s,)/])/gu, " plus ");

export function likeness(ownTitle: string, offerTitle: string): number {
  const [own, offer] = [spelled(ownTitle), spelled(offerTitle)];
  if (doubt(own, offer) || FAKE.test(searchLatin(own)) !== FAKE.test(searchLatin(offer))) return 0;
  const [m1, m2] = [memory(own), memory(offer)];
  if ((m1.disk && m2.disk && m1.disk !== m2.disk) || (m1.ram && m2.ram && m1.ram !== m2.ram)) return 0;
  const [b1, b2] = [brandOf(own), brandOf(offer)];
  if (b1 && b2 && b1 !== b2) return 0;
  const [n1, n2] = [names(own), names(offer)];
  const [d1, d2] = [n1, n2].map((l) => l.filter((w) => DEVICE.has(w)));
  if (d1!.length > 0 && d2!.length > 0 && !d1!.some((w) => d2!.includes(w))) return 0;
  const shared = n1.filter((w) => n2.includes(w));

  // Uzun va noyob raqamli belgi bitta modelni bildiradi.
  const [c1, c2] = [codes(own), codes(offer)];
  const code = c1.filter((a) => c2.some((b) => fits(a, b)));
  const long = code.filter((c) => c.length >= 6);
  if (code.length === 0 && c1.some((c) => c.length >= 6) && c2.some((c) => c.length >= 6)) return 0;

  const [k1, k2] = [marks(own), marks(offer)];
  const theirs = [...k2.strong, ...k2.weak];
  const has = (m: string) => k2.strong.has(m) || code.some((c) => c === m);
  const missing = [...k1.strong].filter((m) => !has(m) && !(/^[a-z]{2,}\d/.test(m) && theirs.some((x) => x === /\d.*$/.exec(m)![0] && shared.length > 0 && !k2.strong.size)));
  const odd = uneven(kinds(own), kinds(offer)) || uneven(k1.tail, k2.tail);
  const proven = (long.length > 0 || (k1.strong.size > 0 && missing.length === 0)) && (shared.length > 0 || (b1 !== null && b1 === b2));

  if (proven) {
    let score = 90 + Math.min(8, shared.length * 2);
    // Kam yozilgan nom: o'xshashi topildi, lekin aynan shu turi ekani noma'lum.
    const vague = (m1.disk === null) !== (m2.disk === null) || [...k1.weak].some((w) => !theirs.some((x) => x.includes(w)) && !searchLatin(offer).includes(w)) || (b1 !== null && b2 === null);
    if ((odd && long.length === 0) || (long.length === 0 && otherSize(own, offer)) || BUNDLE.test(searchLatin(own)) !== BUNDLE.test(searchLatin(offer))) score = 66;
    else if (vague || (TWIN.test(searchLatin(own)) && /\b5g\b/.test(searchLatin(own)) !== /\b5g\b/.test(searchLatin(offer)))) score = SAME - 4;
    return score;
  }
  if (shared.length === 0 || missing.length > 0) return 0;
  // Model belgisi yo'q nom: necha so'zi mos kelgani, "aynan shu" darajasiga yetmaydi.
  const cover = shared.length / Math.min(n1.length, n2.length);
  const joint = shared.length / new Set([...n1, ...n2]).size;
  return Math.min(SAME - 4, Math.round((odd ? 30 : 45) * cover + 35 * joint));
}
