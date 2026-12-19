import { inflateRawSync } from "node:zlib";

/**
 * Excel faylining bitta varag'ini jadvalga aylantiradi. Faqat qiymatlar: formula, makros va havola o'qilmaydi.
 * Fayl begona odamdan kelishi mumkin, shuning uchun hajm, qator va ustun soni cheklangan.
 */
const MAX_PART = 30_000_000;
const MAX_ROWS = 20_000;
const MAX_COLS = 100;
const MAX_SHEETS = 10;

/** null: bu ZIP emas, buzilgan yoki juda katta. */
function entries(file: Buffer): Map<string, () => string> | null {
  const end = file.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0 || end + 22 > file.length) return null;
  const out = new Map<string, () => string>();
  let left = MAX_PART;
  let at = file.readUInt32LE(end + 16);
  for (let n = file.readUInt16LE(end + 10); n > 0; n--) {
    if (at + 46 > file.length || file.readUInt32LE(at) !== 0x02014b50) return null;
    const [method, size] = [file.readUInt16LE(at + 10), file.readUInt32LE(at + 20)];
    const [name, extra, note, start] = [file.readUInt16LE(at + 28), file.readUInt16LE(at + 30), file.readUInt16LE(at + 32), file.readUInt32LE(at + 42)];
    out.set(file.toString("utf8", at + 46, at + 46 + name), () => {
      if (start + 30 > file.length) throw new RangeError("zip");
      const from = start + 30 + file.readUInt16LE(start + 26) + file.readUInt16LE(start + 28);
      const data = file.subarray(from, from + size);
      if (method === 0) return data.toString("utf8");
      if (method !== 8) throw new RangeError("zip");
      const text = inflateRawSync(data, { maxOutputLength: Math.max(1, left) });
      left -= text.length;
      return text.toString("utf8");
    });
    at += 46 + name + extra + note;
  }
  return out;
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w{2,4}));/gi, (all, hex: string, dec: string, name: string) => {
    if (name) return NAMED[name] ?? all;
    const code = hex ? Number.parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
/**
 * Teglarni bir yurishda, orqaga qaytmasdan topadi. Yopilmagan teg ko'p bo'lsa ham vaqt fayl hajmiga teng qoladi.
 * Qaytadi: [belgilari, ichi, boshlangan joyi, tugagan joyi]. O'zi yopiladigan tegning ichi bo'sh.
 */
function* tags(xml: string, name: string): Generator<[string, string, number, number]> {
  const [open, close] = [`<${name}`, `</${name}>`];
  for (let at = xml.indexOf(open); at >= 0; ) {
    const next = xml.charCodeAt(at + open.length);
    // "<c" izlanganda "<cols" ham uchraydi.
    if (next !== 62 && next !== 47 && next > 32) { at = xml.indexOf(open, at + open.length); continue; }
    const end = xml.indexOf(">", at);
    if (end < 0) return;
    const empty = xml[end - 1] === "/";
    const stop = empty ? end + 1 : xml.indexOf(close, end);
    if (stop < 0) return;
    const after = empty ? stop : stop + close.length;
    yield [xml.slice(at + open.length, empty ? end - 1 : end), empty ? "" : xml.slice(end + 1, stop), at, after];
    at = xml.indexOf(open, after);
  }
}
const first = (xml: string, name: string) => { for (const [, inner] of tags(xml, name)) return inner; return ""; };
/** Matn bo'laklarga bo'lingan bo'lishi mumkin; talaffuz izohi (rPh) matn emas. */
const textOf = (xml: string) => {
  let body = "", from = 0;
  for (const [, , at, after] of tags(xml, "rPh")) { body += xml.slice(from, at); from = after; }
  let out = "";
  for (const [, inner] of tags(body + xml.slice(from), "t")) out += plain(inner);
  return out;
};
const columnOf = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** `wanted` birinchi ma'qul topgan varaq olinadi, hech biri to'g'ri kelmasa birinchi to'lasi. */
export function readXlsx(file: Buffer, wanted: (rows: string[][]) => boolean = () => true): string[][] | null {
  try {
    const parts = entries(file);
    if (!parts) return null;
    const sheets = [...parts.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0])).slice(0, MAX_SHEETS);
    if (sheets.length === 0) return null;
    const shared = [...tags(parts.get("xl/sharedStrings.xml")?.() ?? "", "si")].map(([, inner]) => textOf(inner));
    let spare: string[][] | null = null;
    for (const name of sheets) {
      const rows = sheetRows(parts.get(name)!(), shared);
      if (rows.length > 0 && wanted(rows)) return rows;
      if (!spare?.length) spare = rows;
    }
    return spare;
  } catch {
    return null;
  }
}
function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const [, body] of tags(xml, "row")) {
    if (rows.length >= MAX_ROWS) break;
    const row: string[] = [];
    for (const [attrs, inner] of tags(body, "c")) {
      const ref = /\br="([A-Z]{1,3})\d{1,7}"/.exec(attrs)?.[1];
      const at = ref ? columnOf(ref) : row.length;
      if (at >= MAX_COLS) continue;
      const kind = /\bt="(\w{1,12})"/.exec(attrs)?.[1];
      const raw = first(inner, "v");
      while (row.length < at) row.push("");
      row[at] = kind === "s" ? (shared[Number(raw)] ?? "") : kind === "inlineStr" ? textOf(inner) : kind === "str" || raw === "" ? plain(raw) : tidy(raw);
    }
    if (row.some((v) => v.trim() !== "")) rows.push(row);
  }
  return rows;
}
/** Excel sonni 57999.999999999993 deb saqlashi mumkin. Kasr uch xonali qolmaydi: 58333.333 keyin minglik deb o'qilmasin. */
const tidy = (raw: string) => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return plain(raw);
  const unit = Math.abs(n) < 1 ? 10_000 : 100;
  return String(Math.round(n * unit) / unit);
};
