// Uzum komissiya jadvalini (CSV) data/tariffs dagi versiyali faylga aylantiradi.
// Ishlatish: node scripts/tarif-yukla.mjs jadval.csv 2026-10-19 2026-12-19
//   1-sana: stavkalar amal qila boshlagan kun, 2-sana: jadval ko'rilgan kun
import { readFileSync, writeFileSync } from "node:fs";

const [file, effectiveFrom, checkedOn] = process.argv.slice(2);
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
if (!file || !isDay(effectiveFrom) || !isDay(checkedOn)) {
  console.error("Ishlatish: node scripts/tarif-yukla.mjs jadval.csv YYYY-MM-DD YYYY-MM-DD");
  process.exit(1);
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const [head, ...rows] = parseCsv(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const col = (name) => {
  const i = head.indexOf(name);
  if (i < 0) throw new Error(`Ustun topilmadi: ${name}`);
  return i;
};
const idCol = col("category_id");
const levels = [1, 2, 3, 4, 5, 6].map((n) => col(`level${n}_ru`));
const schemes = ["fbo", "fbs", "dbs"].map((s) => col(`${s}_effective_pct`));

const names = [];
const nameIndex = new Map();
const intern = (s) => {
  if (!nameIndex.has(s)) { nameIndex.set(s, names.length); names.push(s); }
  return nameIndex.get(s);
};
const toBp = (s) => {
  if (s.trim() === "") return null;
  const m = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(s.trim());
  if (!m) throw new Error(`Stavka tushunarsiz: ${s}`);
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
};

const categories = rows
  .filter((r) => r.length >= head.length)
  .map((r) => [Number(r[idCol]), levels.map((c) => r[c].trim()).filter(Boolean).map(intern), ...schemes.map((c) => toBp(r[c]))]);
if (new Set(categories.map((c) => c[0])).size !== categories.length) throw new Error("Takrorlangan toifa raqami bor");

const out = `data/tariffs/uzum-commission-${effectiveFrom}.json`;
writeFileSync(out, JSON.stringify({
  marketplace: "uzum",
  kind: "commission",
  effectiveFrom,
  checkedOn,
  source: "https://docs.google.com/spreadsheets/d/1J9EQEJqZcF3eRS4nLLAjR0M8jcb0QabZGFpfIP_mpRU",
  names,
  categories,
}) + "\n");
console.log(`${out}: ${categories.length} toifa`);
