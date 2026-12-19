import type { ItemView } from "./board";
import { MAX_SOM } from "@/core/money";
import type { Product, Rival } from "@/db/repo";
import { LANGS, translator, type Lang } from "@/i18n";

/** Excel formula deb o'qiydigan boshlanishlar: tovar nomi orqali formula ishga tushmasin. */
const cell = (raw: string | number | null) => {
  if (raw === null) return "";
  if (typeof raw === "number") return String(raw);
  const v = raw.replace(/[\r\n]+/g, " ");
  // Vergul bilan ajratadigan dastur katakni o'rtasidan bo'lishi mumkin: undan keyingi belgi ham yopiladi.
  // Havolada esa belgi kodlanadi: havola ishlashda davom etadi.
  const safe = /^https:\/\/\S+$/.test(v) ? v.replace(/[,;](?="*[=+\-@])/g, encodeURIComponent)
    : (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/(?<!^')([,;\t][\s"]*)(?=[=+\-@])/g, "$1'");
  // Matn doim qo'shtirnoqda: vergul bilan ajratadigan Excel ham uni bo'lib tashlamaydi.
  return `"${safe.replace(/"/g, '""')}"`;
};

/** BOM va nuqta-vergul: Excel kirill va o'zbek harflarini to'g'ri ochadi. */
export const sheet = (rows: (string | number | null)[][]) => `\uFEFF${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;

export function exportCsv(lang: Lang, items: ItemView[], products: Product[]): string {
  const t = translator(lang);
  const byId = new Map(products.map((p) => [p.id, p]));
  const head = ["csv.id", "csv.sku", "csv.title", "csv.variant", "csv.price", "csv.cost", "csv.floor", "csv.suggest", "csv.profit", "csv.state"] as const;
  const rows = items.map((i) => {
    const p = byId.get(i.id)!;
    return [i.id, p.external_sku, i.title, i.variant, i.price, p.cost, i.floor, i.suggested?.price ?? null, i.result?.profit ?? null, t(`state.${i.state}`)];
  });
  return sheet([head.map((h) => t(h)), ...rows]);
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const first = src.slice(0, src.search(/[\r\n]|$/));
  const sep = [";", "\t", ","].find((s) => first.includes(s)) ?? ";";
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') [value, i] = [value + '"', i + 1];
      else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"' && value === "") quoted = true;
    else if (c === sep) {
      row.push(value);
      value = "";
    }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(value);
      rows.push(row);
      [row, value] = [[], ""];
    } else value += c;
  }
  if (value !== "" || row.length > 0) rows.push([...row, value]);
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

type Head = "csv.id" | "csv.cost" | "csv.rival" | "csv.rival.link" | "csv.rival.name" | "csv.rival.price";
/** Ustun nomidan topiladi, tartibi va tili muhim emas. */
const columnOf = (head: string[] | undefined, key: Head) => {
  // Odam sarlavhani o'zi yozsa, tutuq belgisi boshqa bo'lishi mumkin.
  const plain = (s: string) => s.trim().toLowerCase().replace(/[\u02BB\u02BC\u2018\u2019`]/g, "'");
  const names = LANGS.map((l) => plain(translator(l.code)(key)));
  return head?.findIndex((h) => names.includes(plain(h))) ?? -1;
};
const MAX_LINES = 20_000;
/** Butun so'm. Excel qo'shgan bo'sh joy va ",00" olib tashlanadi; tushunarsiz bo'lsa null. */
const somOf = (raw: string): number | null => {
  const plain = raw.replace(/[\s\u00A0\u202F]/g, "").replace(/[.,]00?$/, "");
  const n = /^\d{1,9}$/.test(plain) ? Number(plain) : 0;
  return n > 0 && n <= MAX_SOM ? n : null;
};
const idOf = (raw: string | undefined) => {
  const n = Number((raw ?? "").trim() || NaN);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export interface CostRows {
  costs: { id: number; cost: number }[];
  /** Tushunib bo'lmagan qatorlar, fayldagi raqami bilan. */
  skipped: number[];
}
/** Yuklab olingan jadvalni qaytarib o'qiydi. null: bizning jadval emas. */
export function readCosts(source: string | string[][]): CostRows | null {
  const [head, ...rows] = typeof source === "string" ? parseCsv(source) : source;
  const [idAt, costAt] = [columnOf(head, "csv.id"), columnOf(head, "csv.cost")];
  if (idAt < 0 || costAt < 0 || rows.length > MAX_LINES) return null;
  const out: CostRows = { costs: [], skipped: [] };
  rows.forEach((r, n) => {
    const raw = (r[costAt] ?? "").trim();
    if (raw === "") return; // to'ldirilmagan qator xato emas
    const [id, cost] = [idOf(r[idAt]), somOf(raw)];
    if (id === null || cost === null) out.skipped.push(n + 2);
    else out.costs.push({ id, cost });
  });
  return out;
}

/** Har tovarga raqobatchilari va bitta bo'sh qator: yangisi shu qatorga yoziladi. */
export function exportRivals(lang: Lang, products: Product[], rivals: Rival[]): string {
  const t = translator(lang);
  const of = Map.groupBy(rivals, (r) => r.product_id);
  const head = ["csv.id", "csv.title", "csv.variant", "csv.price", "csv.rival", "csv.rival.link", "csv.rival.name", "csv.rival.price"] as const;
  const rows = products.flatMap((p) => {
    const own = [p.id, p.title, p.variant, p.price];
    return [...(of.get(p.id) ?? []).map((r) => [...own, r.id, r.url, r.seller ?? r.title, r.price]), [...own, null, null, null, null]];
  });
  return sheet([head.map((h) => t(h)), ...rows]);
}
export interface RivalRow {
  line: number;
  product: number;
  /** Jadvalda turgan raqobatchining raqami. null: yangi qator. */
  rival: number | null;
  link: string;
  name: string;
  price: number;
}
export function readRivals(source: string | string[][]): { rows: RivalRow[]; skipped: number[] } | null {
  const [head, ...lines] = typeof source === "string" ? parseCsv(source) : source;
  const at = { id: columnOf(head, "csv.id"), rival: columnOf(head, "csv.rival"), link: columnOf(head, "csv.rival.link"), name: columnOf(head, "csv.rival.name"), price: columnOf(head, "csv.rival.price") };
  if (at.id < 0 || at.price < 0 || (at.link < 0 && at.name < 0) || lines.length > MAX_LINES) return null;
  const out: { rows: RivalRow[]; skipped: number[] } = { rows: [], skipped: [] };
  lines.forEach((r, n) => {
    const text = (i: number) => (i < 0 ? "" : (r[i] ?? "")).trim().replace(/^'(?=[=+\-@])/, "");
    const [link, name, raw] = [text(at.link), text(at.name), text(at.price)];
    if (!link && !name && !raw) return;
    const [product, price] = [idOf(r[at.id]), somOf(raw)];
    if (product === null || price === null) out.skipped.push(n + 2);
    else out.rows.push({ line: n + 2, product, rival: idOf(r[at.rival]), link: link.slice(0, 600), name: name.slice(0, 120), price });
  });
  return out;
}
