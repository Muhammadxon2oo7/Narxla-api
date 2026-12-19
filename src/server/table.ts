import { MAX_SOM, type Bp, type Som } from "@/core/money";
import { searchLatin } from "@/i18n/script";
import { parseCsv } from "./csv";
import { readXlsx } from "./xlsx";

/** Istalgan marketdan yuklab olingan jadvalni o'qiydi: ustunlar nomidan topiladi, topilmaganini odam ko'rsatadi. */
export const COLUMNS = ["title", "price", "cost", "variant", "code", "stock", "sold", "commission", "delivery"] as const;
export type Column = (typeof COLUMNS)[number];
export type ColumnMap = Partial<Record<Column, number>>;

export interface TableItem {
  title: string;
  price: Som;
  variant: string | null;
  code: string | null;
  cost: Som | null;
  stock: number | null;
  sold: number | null;
  commission: Bp | null;
  delivery: Som | null;
}

/** Nomlar tutuqsiz lotinda solishtiriladi, shuning uchun o'zbekcha, kirillcha va ruschasi bitta qoidada. */
const WORDS: Record<Column, RegExp> = {
  title: /^(tovar|mahsulot|nomi|nom|nazvanie|naimenovanie|title|name|product)\b|tovar nomi|mahsulot nomi|nazvanie|naimenovanie|product name/,
  cost: /tannarx|olingan|xarid|kelish narx|sebestoimost|zakup|cost price|^cost\b/,
  price: /\bnarx|\bsena\b|stoimost|\bprice\b/,
  variant: /^tur|variant|razmer|olcham|\brang|^svet\b|xarakteristik|variatsiya/,
  code: /artikul|\bkodi?\b|^sku\b|shtrix|shtrih|barkod|barcode/,
  stock: /qoldiq|ostat|omborda|\bstock\b|^soni$|kolichestvo|miqdor/,
  sold: /sotildi|sotilgan|sotuv soni|prodan|prodaj|zakazan|^zakazi|\bsold\b|\borders\b/,
  commission: /komissi|commission/,
  delivery: /yetkaz|logistik|dostavk|delivery/,
};
/** So'zi mos kelsa ham boshqa narsani bildiradi: "Срок доставки" kun, "Сумма продаж" pul, "Размер НДС" soliq. */
const DATE = /\bdata\b|\bsana|\bdate\b/;
const MONEY = /\bsumma|\bsom\b|\brub|₽|narx|\bsena\b|stoimost|viruchk|tushum|daromad|foyda|amount|revenue/;
const NOT: Partial<Record<Column, RegExp[]>> = {
  title: [/\bid\b|\bkod|artikul|\bsku\b|brend|brand|kategori|turkum|magazin|dokon|sotuvchi|prodav/],
  cost: [DATE],
  price: [DATE, /narxla|tannarx|olingan|xarid|eng past|eski|oldingi|chizilgan|do skidki|bez skidki|stara|sebestoimost|zakup|dostavk|yetkaz|logistik|xranen|saqlash|minimal|old price|cost/],
  variant: [/\bnds\b|\bqqs\b|skidk|chegirma|komissi|\bsena\b|narx|upakov|qadoq|foto|rasm/],
  stock: [DATE, MONEY, /prodaj|prodan|sotuv|sotil|zakaz|sold|order/],
  sold: [DATE, MONEY],
  commission: [DATE, MONEY],
  delivery: [DATE, /srok|muddat|\bkun|\bdney|\bdni|\bdays?\b|sposob|usul|\btip\b|status|holat|manzil|adres|sxema|punkt/],
};
/** Bir nechta narx ustuni bo'lsa: xaridor hozir to'laydigani birinchi, shart bilan beriladigani oxirgi. */
const PRICE_FIRST = /so skidk|s uchetom skidk|chegirma|hozirgi|tekush|sotuv narx|current|sale price/;
const PRICE_LAST = /premium|novaya|\bnov|yangi|aksi|optov|ulgurji|maksimal|rekomend|tavsiya/;
const NUMERIC = new Set<Column>(["cost", "price", "stock", "sold", "commission", "delivery"]);

const clean = (s: string) => searchLatin(s.slice(0, 200)).replace(/\s+/g, " ").trim();
/** `rows`: sarlavha ostidagi qatorlar. Bo'sh ustun to'ldirilgani turganda olinmaydi. */
function guess(head: string[], rows: string[][]): ColumnMap {
  const names = head.map(clean);
  const map: ColumnMap = {};
  const taken = new Set<number>();
  const filled = (i: number) => rows.some((r) => readNumber(r[i] ?? "") !== null);
  for (const c of ["cost", "price", "title", "variant", "code", "sold", "stock", "commission", "delivery"] as const) {
    const found = names
      .map((name, i) => ({ name, i }))
      .filter(({ name, i }) => name && name.length < 80 && !taken.has(i) && WORDS[c].test(name) && !NOT[c]?.some((no) => no.test(name)))
      .map((x) => ({ ...x, rank: (NUMERIC.has(c) && !filled(x.i) ? 10 : 0) + (c !== "price" ? 0 : PRICE_LAST.test(x.name) ? 2 : PRICE_FIRST.test(x.name) ? 0 : 1) }))
      // Qisqa nom aniqroq: "Narx" turganda "Narx, aksiya bilan" olinmaydi.
      .sort((a, b) => a.rank - b.rank || a.name.length - b.name.length || a.i - b.i)[0];
    if (!found) continue;
    map[c] = found.i;
    taken.add(found.i);
  }
  return map;
}

/** "58 000", "58,000.00", "58.000 so'm", "1 234,5". Nuqta yoki verguldan keyin uch raqam turgan bo'lsa, u minglik. */
export function readNumber(text: string): number | null {
  // Undan uzun katak son emas. Chegara bo'lmasa, ataylab yozilgan uzun satr serverni band qiladi.
  if (text.length > 40) return null;
  let s = text.replace(/[^\d.,-]/g, "").replace(/^[.,]+|[.,]+$/g, "");
  if (!/^-?\d/.test(s)) return null;
  const last = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  if (last >= 0) {
    const mark = s[last]!;
    const tail = s.length - last - 1;
    const alone = s.indexOf(mark) === last;
    const other = s.includes(mark === "." ? "," : ".");
    const decimal = alone && (other || tail !== 3 || /^-?0[.,]/.test(s));
    s = decimal ? `${s.slice(0, last).replace(/[.,]/g, "")}.${s.slice(last + 1)}` : s.replace(/[.,]/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const som = (v: string | undefined): Som | null => {
  const n = v === undefined ? null : readNumber(v);
  return n === null || n < 0 || n > MAX_SOM ? null : Math.round(n);
};
const percent = (v: string | undefined): Bp | null => {
  const n = v === undefined ? null : readNumber(v);
  if (n === null || n < 0) return null;
  // Excel foizni ulush qilib saqlaydi: 15% o'rniga 0.15.
  const p = n > 0 && n < 1 && !v!.includes("%") ? n * 100 : n;
  return p <= 90 ? Math.round(p * 100) : null;
};

export interface Table {
  head: string[];
  rows: string[][];
  map: ColumnMap;
}
/** Marketlar jadval tepasiga izoh qo'yadi, shuning uchun sarlavha birinchi 20 qatordan izlanadi. */
export function readTable(rows: string[][]): Table | null {
  let best: { at: number; map: ColumnMap; n: number } | null = null;
  rows.slice(0, 20).forEach((row, at) => {
    const map = guess(row, rows.slice(at + 1, at + 51));
    const n = Object.keys(map).length;
    if (n >= 2 && (map.title !== undefined || map.price !== undefined) && n > (best?.n ?? 0)) best = { at, map, n };
  });
  const found = best as { at: number; map: ColumnMap } | null;
  if (found) return { head: rows[found.at]!, rows: rows.slice(found.at + 1), map: found.map };
  const width = Math.max(0, ...rows.slice(0, 20).map((r) => r.length));
  if (width < 2) return null;
  // Sarlavhasiz nusxa: birinchi matnli ustun nom, undan keyingi sonli ustun narx.
  const first = rows[0]!;
  const title = first.findIndex((v) => /\p{L}{2}/u.test(v));
  const price = first.findIndex((v, i) => i > title && (readNumber(v) ?? 0) >= 100);
  return { head: Array.from({ length: width }, () => ""), rows, map: { ...(title >= 0 && { title }), ...(price >= 0 && { price }) } };
}

export interface TableItems {
  items: TableItem[];
  /** Tushunib bo'lmagan qatorlarning boshi: odam qaysi tovar ekanini darrov taniydi. */
  skipped: string[];
}
export const MAX_ITEMS = 5_000;
export function tableItems(t: Table, map: ColumnMap): TableItems {
  const out: TableItems = { items: [], skipped: [] };
  const at = (r: string[], c: Column) => (map[c] === undefined ? undefined : r[map[c]]?.trim() || undefined);
  const seen = new Set<string>();
  for (const r of t.rows) {
    const title = at(r, "title")?.replace(/\s+/g, " ").slice(0, 300);
    const price = som(at(r, "price"));
    if (!title && price === null) continue; // bo'sh yoki izoh qatori
    const stock = som(at(r, "stock"));
    const sold = som(at(r, "sold"));
    const item: TableItem = {
      title: title ?? "", price: price ?? 0, variant: at(r, "variant")?.slice(0, 200) ?? null, code: at(r, "code")?.slice(0, 80) ?? null,
      cost: som(at(r, "cost")) || null, stock, sold, commission: percent(at(r, "commission")), delivery: som(at(r, "delivery")),
    };
    const key = [item.code, item.title, item.variant].join("\n").toLowerCase();
    if (!title || !price || seen.has(key) || out.items.length >= MAX_ITEMS) {
      out.skipped.push(r.map((v) => v.trim()).filter(Boolean).slice(0, 3).join(", ").slice(0, 80));
      continue;
    }
    seen.add(key);
    out.items.push(item);
  }
  return out;
}
type Known = Pick<TableItem, "code" | "title" | "variant">;
const low = (v: string | null) => v?.toLowerCase() ?? "";
/**
 * Jadvaldagi tovar oldin yuklanganlarning qaysi biri ekanini topadi: aniq moslikdan bo'shiga qarab.
 * Artikul yoki tur ustuni keyin qo'shilsa ham tovar tanish qoladi, tannarxi va tarixi yo'qolmaydi. Ikki tomonda ham yagona bo'lmasa, bog'lanmaydi.
 */
export function matchKnown<T extends Known>(items: TableItem[], known: T[]): Map<TableItem, T> {
  const out = new Map<TableItem, T>();
  const loose = (a: Known, b: Known) => !a.variant || !b.variant;
  const sameCode = (a: Known, b: Known) => !a.code || !b.code || low(a.code) === low(b.code);
  const levels: { key: (x: Known) => string | null; fits?: (a: Known, b: Known) => boolean }[] = [
    { key: (x) => x.code && [x.code, x.title, x.variant ?? ""].join("\n") },
    { key: (x) => x.code && [x.code, x.variant ?? ""].join("\n") },
    { key: (x) => x.code, fits: loose },
    { key: (x) => [x.title, x.variant ?? ""].join("\n"), fits: sameCode },
    { key: (x) => x.title, fits: (a, b) => loose(a, b) && sameCode(a, b) },
  ];
  const used = new Set<T>();
  for (const { key, fits } of levels) {
    const olds = Map.groupBy(known.filter((k) => !used.has(k) && key(k)), (k) => low(key(k)));
    for (const [k, mine] of Map.groupBy(items.filter((i) => !out.has(i) && key(i)), (i) => low(key(i)))) {
      const old = olds.get(k);
      if (mine.length !== 1 || old?.length !== 1 || (fits && !fits(mine[0]!, old[0]!))) continue;
      out.set(mine[0]!, old[0]!);
      used.add(old[0]!);
    }
  }
  return out;
}

/** Fayl yoki Excel'dan ko'chirib qo'yilgan kataklar. null: o'qib bo'lmadi. */
export function openTable(source: { file: Buffer } | { text: string }): Table | null {
  // Ko'p hisobotning birinchi varag'i izoh: tovar nomi va narxi bor varaq izlanadi.
  const rows = "text" in source ? parseCsv(source.text) : fileRows(source.file, hasGoods);
  return rows && rows.length > 0 ? readTable(rows) : null;
}
const hasGoods = (rows: string[][]) => {
  const t = readTable(rows);
  return t !== null && t.head.some(Boolean) && t.map.title !== undefined && t.map.price !== undefined;
};
/** Excel yoki CSV fayl qatorlari. Boshqa turdagi fayl: null. */
export const fileRows = (file: Buffer, wanted?: (rows: string[][]) => boolean): string[][] | null =>
  file.subarray(0, 2).toString("latin1") === "PK" ? readXlsx(file, wanted) : file.includes(0) ? null : parseCsv(decode(file));
/** Ruscha Excel CSV faylini Windows-1251 da saqlaydi. */
function decode(file: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(file);
  } catch {
    return new TextDecoder("windows-1251").decode(file);
  }
}
