import { MAX_SOM } from "@/core/money";

export interface Amount {
  som: number;
  /** "50" deb yozilgan: ellik so'mmi, ellik mingmi, aniq emas. */
  unclear: boolean;
}
const UNIT = /(ming|минг|тыс\.?|тысяч[аи]?|k|к|mln\.?|million|млн\.?|миллион(?:а|ов)?)?\s*(?:so['\u2018\u2019\u02BB`]?m|сўм|сум(?:ов|а)?|uzs)?\s*$/iu;

/** "58 000", "58ming", "58.000 so'm", "1,5 mln". Tushunmasa null: taxmin qilmaydi. */
export function parseAmount(text: string): Amount | null {
  const tail = text.trim().toLowerCase();
  const unit = UNIT.exec(tail)!;
  const digits = tail.slice(0, unit.index).trim();
  if (!/^\d[\d\s\u00A0.,']*$/.test(digits)) return null;
  const word = unit[1] ?? "";
  const scale = /^(mln|million|млн|миллион)/.test(word) ? 1_000_000 : word ? 1_000 : 1;
  let som: number;
  if (scale > 1 && /^\d{1,4}[.,]\d{1,3}$/.test(digits)) {
    const [whole, rest] = digits.split(/[.,]/) as [string, string];
    som = Number(whole) * scale + Number(rest.padEnd(6, "0")) * (scale / 1_000_000);
  } else {
    // Ajratgich faqat mingliklar orasida bo'ladi: "58.000" ha, "58.5" yo'q.
    if (!/^(\d+|\d{1,3}(?:[\s\u00A0.,']+\d{3})+)$/.test(digits)) return null;
    som = Number(digits.replace(/\D/g, "")) * scale;
  }
  if (!Number.isSafeInteger(som) || som <= 0 || som > MAX_SOM) return null;
  return { som, unclear: scale === 1 && som < 1_000 };
}

/** "termos 58 000" -> tovar va summa. Summa bo'lmasa, butun matn tovar nomi. */
export function splitProduct(text: string): { name: string; amount: Amount | null } {
  const m = /^(.*?[^\d\s.,'])[\s:,]+(\d[\d\s\u00A0.,']*\s*\S{0,9}(?:\s+\S{2,5})?)$/u.exec(text.trim());
  const amount = m && parseAmount(m[2]!);
  // "termos 1 litr", "2 kishilik" kabi nomlar summa emas.
  return m && amount && !amount.unclear ? { name: m[1]!, amount } : { name: text.trim(), amount: null };
}

const LEAST = 3;
/** "99 000, 104 000, 115 000" yoki har qatorda bittadan. Bittasi tushunarsiz bo'lsa null: noto'g'ri o'rtacha chiqmasin. */
export function parsePrices(text: string): number[] | null {
  const parts = text.split(/\n|;|,\s+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < LEAST) return null;
  const found = parts.map((s) => parseAmount(s) ?? splitProduct(s).amount);
  // Ro'yxatda "104" doim 104 ming degani: 104 so'mlik tovar yo'q.
  return found.every((a) => a !== null) ? found.map((a) => (a.unclear ? a.som * 1_000 : a.som)) : null;
}

/** API kalit yoki tokenga o'xshash matn: uzun, bo'shliqsiz, harf va raqam aralash. */
export const looksLikeKey = (text: string) => {
  const t = text.trim();
  return /^\S{24,}$/.test(t) && /^[\x21-\x7E]+$/.test(t) && /\d/.test(t) && /[a-z]/i.test(t) && !/^https?:\/\//i.test(t);
};
