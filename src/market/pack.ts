import type { Bp, Som } from "@/core/money";
import type { Lang } from "@/db/repo";
import { inScript } from "@/i18n/format";
import type { MarketCode } from "./map";

/** Statistika qo'mitasining ochiq jadvallaridan olingan qism. Har qatorda oylar bo'yicha qiymat, kuzatilmagan oy null. */
export interface MarketRow {
  uz: string;
  ru: string;
  v: (number | null)[];
}
export interface MarketTable {
  /** Manbadagi ko'rsatkich raqami. */
  id: number;
  /** Manba o'zi yangilagan kun. */
  updatedOn: string;
  /** "2026-11" ko'rinishida, eskisidan yangisiga. */
  months: string[];
  rows: Record<string, MarketRow>;
}
export interface MarketPack {
  /** Biz o'qigan kun. */
  checkedOn: string;
  /** Narx indeksi, o'tgan oyga nisbatan foizda: 100.5 bu 0,5 foiz qimmatlashdi degani. */
  index: MarketTable;
  /** Do'konlardagi o'rtacha narx, so'mda. */
  store: MarketTable;
}

export const SOURCE = "https://siat.stat.uz";
/** Hamma tovar va xizmat, oziq-ovqat, nooziq-ovqat. */
export const ALL = "1", FOODS = "1.02", GOODS = "1.03";

/** Oxirgi `n` oyning ko'paytmasi. Bitta oyi ham kuzatilmagan bo'lsa, null: oraliqni o'zimiz to'ldirmaymiz. */
export function change(row: MarketRow | undefined, n: number): Bp | null {
  const last = row?.v.slice(-n) ?? [];
  if (last.length < n || last.some((x) => x === null)) return null;
  // Manba yuzdan birgacha beradi, ko'paytmada o'ndan birdan aniqrog'i yolg'on aniqlik bo'lardi.
  return Math.round((last.reduce<number>((m, x) => m * (x! / 100), 1) - 1) * 1_000) * 10;
}

const named = (r: MarketRow, lang: Lang) => (lang === "ru" ? r.ru : inScript(lang, r.uz));

export interface TypeChange {
  code: string;
  name: string;
  year: Bp;
  month: Bp | null;
  /** Kuzatilgan oylar bo'yicha narx darajasi, birinchi oy 100. Uzilish bo'lsa, undan keyingisidan boshlanadi. */
  line: number[];
}
/** Oyma-oy ko'paytma: haqiqiy ko'rsatkich, orasi to'ldirilmaydi. */
export function levels(row: MarketRow): number[] {
  const v = row.v.slice(row.v.lastIndexOf(null) + 1);
  let at = 100;
  return [100, ...v.map((x) => (at *= x! / 100))].map((x) => Math.round(x * 10) / 10);
}
export function typeChange(pack: MarketPack, code: string, lang: Lang): TypeChange | null {
  const row = pack.index.rows[code];
  const year = change(row, 12);
  return row && year !== null ? { code, name: named(row, lang), year, month: change(row, 1), line: levels(row) } : null;
}

export interface StorePrice {
  name: string;
  price: Som;
  /** Bir yil oldingi o'sha oydagi narx. */
  before: Som | null;
}
export function storePrice(pack: MarketPack, key: number, lang: Lang): StorePrice | null {
  const row = pack.store.rows[key];
  const price = row?.v.at(-1);
  const before = row?.v.at(-13);
  return row && price ? { name: named(row, lang), price: Math.round(price), before: before ? Math.round(before) : null } : null;
}

export interface MarketView {
  /** Shu turdagi tovar. null: manbada bunday tur yo'q, unda faqat umumiy o'zgarish aytiladi. */
  type: TypeChange | null;
  all: TypeChange | null;
  store: StorePrice | null;
  month: string;
  storeMonth: string;
  updatedOn: string;
}
export function marketView(pack: MarketPack, code: MarketCode | null, group: string, lang: Lang): MarketView {
  return {
    type: code?.item ? typeChange(pack, code.item, lang) : null,
    all: typeChange(pack, group, lang),
    store: code?.store ? storePrice(pack, code.store, lang) : null,
    month: pack.index.months.at(-1)!,
    storeMonth: pack.store.months.at(-1)!,
    updatedOn: pack.index.updatedOn,
  };
}
/** Ikkitadan yangisi. Tarmoqdan kelgani eskiroq bo'lib qolsa ham orqaga qaytmaymiz. */
export const newer = (a: MarketPack, b: MarketPack | null): MarketPack =>
  b && `${b.index.months.at(-1)}${b.store.months.at(-1)}${b.checkedOn}` > `${a.index.months.at(-1)}${a.store.months.at(-1)}${a.checkedOn}` ? b : a;
