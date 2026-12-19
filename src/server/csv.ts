import type { ItemView } from "./board";
import { MAX_SOM } from "@/core/money";
import type { Product } from "@/db/repo";
import { LANGS, translator, type Lang } from "@/i18n";

/** Excel formula deb o'qiydigan boshlanishlar: tovar nomi orqali formula ishga tushmasin. */
const cell = (v: string | number | null) => {
  if (v === null) return "";
  if (typeof v === "number") return String(v);
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  // Matn doim qo'shtirnoqda: vergul bilan ajratadigan Excel ham uni bo'lib tashlamaydi.
  return `"${safe.replace(/"/g, '""')}"`;
};

export function exportCsv(lang: Lang, items: ItemView[], products: Product[]): string {
  const t = translator(lang);
  const byId = new Map(products.map((p) => [p.id, p]));
  const head = ["csv.id", "csv.sku", "csv.title", "csv.variant", "csv.price", "csv.cost", "csv.floor", "csv.suggest", "csv.profit", "csv.state"] as const;
  const rows = items.map((i) => {
    const p = byId.get(i.id)!;
    return [i.id, p.external_sku, i.title, i.variant, i.price, p.cost, i.floor, i.suggested?.price ?? null, i.result?.profit ?? null, t(`state.${i.state}`)];
  });
  // BOM va nuqta-vergul: Excel kirill va o'zbek harflarini to'g'ri ochadi.
  return `\uFEFF${[head.map((h) => t(h)), ...rows].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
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

export interface CostRows {
  costs: { id: number; cost: number }[];
  /** Tushunib bo'lmagan qatorlar, fayldagi raqami bilan. */
  skipped: number[];
}
/** Yuklab olingan jadvalni qaytarib o'qiydi. Ustunlar nomidan topiladi, tartibi muhim emas. null: bizning jadval emas. */
export function readCosts(text: string): CostRows | null {
  const [head, ...rows] = parseCsv(text);
  const names = (key: "csv.id" | "csv.cost") => LANGS.map((l) => translator(l.code)(key).toLowerCase());
  const find = (key: "csv.id" | "csv.cost") => head?.findIndex((h) => names(key).includes(h.trim().toLowerCase())) ?? -1;
  const [idAt, costAt] = [find("csv.id"), find("csv.cost")];
  if (idAt < 0 || costAt < 0 || rows.length > 20_000) return null;
  const out: CostRows = { costs: [], skipped: [] };
  rows.forEach((r, n) => {
    const raw = (r[costAt] ?? "").trim();
    if (raw === "") return; // to'ldirilmagan qator xato emas
    const id = Number(r[idAt]);
    const plain = raw.replace(/[\s\u00A0\u202F]/g, "").replace(/[.,]00?$/, "");
    const cost = /^\d{1,9}$/.test(plain) ? Number(plain) : NaN;
    if (!Number.isSafeInteger(id) || id <= 0 || !(cost > 0) || cost > MAX_SOM) out.skipped.push(n + 2);
    else out.costs.push({ id, cost });
  });
  return out;
}
