import { z } from "zod";
import { USED_CODES } from "./map";
import { ALL, FOODS, GOODS, SOURCE, type MarketPack, type MarketRow, type MarketTable } from "./pack";

/**
 * Statistika qo'mitasining ochiq ma'lumotlari: https://siat.stat.uz, CC BY 4.0.
 * Faqat o'qiladi, kalit va foydalanuvchi ma'lumoti yuborilmaydi. Manzil o'zgarmas, raqam faqat pastdagi ikkitadan biri.
 */
const TABLES = { index: 4585, store: 1329 } as const;
type Kind = keyof typeof TABLES;
/** Ikki yil: bir yillik o'zgarish va shu oyning bir yil oldingi narxi uchun yetadi. */
const MONTHS = 24;
/** Bitta oyda narx bunchalik o'zgarmaydi: undan tashqarisi boshqa o'lchov yoki xato. */
const SANE: Record<Kind, [number, number]> = { index: [20, 500], store: [100, 10_000_000] };

type Transport = (url: string, init: RequestInit) => Promise<Response>;
const network: Transport = (url, init) => fetch(url, init);
async function read(path: string, transport: Transport): Promise<unknown> {
  const r = await transport(`${SOURCE}/api/sdmx/${path}`, { method: "GET", headers: { Accept: "application/json" }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(40_000) });
  if (!r.ok) throw new Error(`siat: ${r.status}`);
  return r.json();
}

const About = z.object({ id: z.int(), updated_xlsx: z.string().regex(/^\d{4}-\d{2}-\d{2}T/) });
const Rows = z.array(z.object({ code: z.string().nullish(), name_uz: z.string().min(1).max(600), name_ru: z.string().min(1).max(600), data: z.array(z.record(z.string(), z.number().nullable())) })).min(10).max(5_000);

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/\s+([,)])/g, "$1").trim();
/** Faqat tovarlar va umumiy ko'rsatkichlar olinadi, xizmatlar emas. */
const wanted: Record<Kind, (code: string) => string | null> = {
  index: (c) => ([ALL, FOODS, GOODS].includes(c) || /^0[12]\.\d/.test(c) ? c : null),
  store: (c) => (/^\d+$/.test(c) ? String(Number(c)) : null),
};

/** Javobni tekshirib, ixcham jadvalga o'giradi. Shakli boshqacha bo'lsa, xato beradi va eski nusxa joyida qoladi. */
export function parseTable(kind: Kind, body: unknown, updatedOn: string): MarketTable {
  const list = Rows.parse(body).map((r) => ({ ...r, at: new Map(r.data.flatMap((x) => Object.entries(x)).map(([k, v]) => [/^(\d{4})-M(\d{2})$/.exec(k)?.slice(1).join("-") ?? "", v])) }));
  const months = [...new Set(list.flatMap((r) => [...r.at.keys()]))].filter(Boolean).sort().slice(-MONTHS);
  if (months.length < 13) throw new Error("siat: oylar kam");
  const [low, high] = SANE[kind];
  const rows: Record<string, MarketRow> = {};
  for (const r of list) {
    const code = r.code ? wanted[kind](r.code.trim()) : null;
    if (!code) continue;
    // Nol "kuzatilmagan" degani: uni narx deb olmaymiz.
    const v = months.map((m) => r.at.get(m) || null);
    if (v.some((x) => x !== null && (x < low || x > high))) throw new Error("siat: qiymat chegaradan tashqarida");
    rows[code] = { uz: clean(r.name_uz), ru: clean(r.name_ru), v };
  }
  const need = kind === "index" ? [ALL, FOODS, GOODS, ...USED_CODES.items] : USED_CODES.stores.map(String);
  const gone = need.filter((c) => !rows[c]);
  if (gone.length > 0) throw new Error(`siat: kodlar yo'q ${gone.slice(0, 5).join(" ")}`);
  return { id: TABLES[kind], updatedOn, months, rows };
}

/** Avval faqat yangilangan kuni so'raladi. Katta jadval o'sha kun o'zgargandagina yuklanadi. */
export async function readMarket(old: MarketPack | null, day: string, transport: Transport = network): Promise<MarketPack> {
  const one = async (kind: Kind): Promise<MarketTable> => {
    const about = About.parse(await read(`${TABLES[kind]}/`, transport));
    const updatedOn = about.updated_xlsx.slice(0, 10);
    const known = old?.[kind];
    if (known && known.updatedOn >= updatedOn) return known;
    const fresh = parseTable(kind, await read(`${TABLES[kind]}/table/`, transport), updatedOn);
    if (known && fresh.months.at(-1)! < known.months.at(-1)!) throw new Error("siat: oy orqaga ketdi");
    return fresh;
  };
  return { checkedOn: day, index: await one("index"), store: await one("store") };
}
