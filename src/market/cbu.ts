import { z } from "zod";
import snapshot from "../../data/market/cbu-2026-12-19.json";
import type { Db } from "@/db";
import { errorKind, log } from "@/server/log";
import { tashkentDay } from "@/tariffs";

/** Markaziy bankning rasmiy kurslari. Bank bu manzilni boshqa saytlar avtomatik o'qishi uchun ochgan. */
const SOURCE = "https://cbu.uz/uz/arkhiv-kursov-valyut/json";
export const CCY = ["USD", "CNY", "RUB", "TRY", "EUR"] as const;
export type Ccy = (typeof CCY)[number];
/** Kun va 1 birlik valyutaning so'mdagi narxi. */
export interface RateDay { day: string; rates: Record<Ccy, number> }
/** Eskisidan yangisiga: o'tgan oylarning birinchi kuni va oxirgi kun. */
export type Rates = RateDay[];
export const RATES = snapshot as Rates;

type Transport = (url: string, init: RequestInit) => Promise<Response>;
const network: Transport = (url, init) => fetch(url, init);
const Row = z.object({ Ccy: z.string(), Nominal: z.string().regex(/^\d+$/), Rate: z.string().regex(/^\d+(\.\d+)?$/), Date: z.string().regex(/^\d{2}\.\d{2}\.\d{4}$/) });

/** Bir kunning hamma kursi. Dam olish kuni so'ralsa, bank oxirgi kursni beradi: shuning uchun kun javobdan olinadi. */
export async function readRates(day: string, transport: Transport = network): Promise<RateDay> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("cbu: kun");
  const r = await transport(`${SOURCE}/all/${day}/`, { method: "GET", headers: { Accept: "application/json" }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`cbu: ${r.status}`);
  const rows = z.array(Row).min(10).max(300).parse(await r.json());
  const rates = Object.fromEntries(CCY.map((c) => {
    const x = rows.find((v) => v.Ccy === c);
    const rate = x ? Number(x.Rate) / Number(x.Nominal) : 0;
    if (!(rate > 0 && rate < 1_000_000)) throw new Error("cbu: kurs");
    return [c, Math.round(rate * 100) / 100];
  })) as Record<Ccy, number>;
  return { day: rows.find((v) => v.Ccy === "USD")!.Date.split(".").reverse().join("-"), rates };
}

/** Shu kundan necha oy oldingi kun. */
export const monthsAgo = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 10); };
/** Tahlil shu oylarga solishtiradi. */
export const SPANS = { m1: 1, m3: 3, y1: 12 } as const;
export const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const MONTHS = 12;
/** Kerakli kunlar: oxirgi 12 oyning birinchi kuni. Bank dam olish kunida eskiroq sanani beradi, oy shu sababli alohida saqlanadi. */
export const monthStarts = (today: string): string[] => {
  const [y, m] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: MONTHS + 1 }, (_, i) => new Date(Date.UTC(y, m - 1 - MONTHS + i, 1)).toISOString().slice(0, 10));
};
export function storedRates(db: Db): Rates {
  const rows = db.prepare("SELECT day, body FROM rates ORDER BY day").all() as { day: string; body: string }[];
  const all = new Map(RATES.map((r) => [r.day, r]));
  for (const r of rows) all.set(r.day, { day: r.day, rates: JSON.parse(r.body) as Record<Ccy, number> });
  return [...all.values()].sort((a, b) => a.day.localeCompare(b.day));
}
/** Kuniga bir marta: bugungi kurs va solishtiriladigan kunlardan yetishmagani. Javob kelmasa, oldingi kurs o'z sanasi bilan qoladi. */
export async function refreshRates(db: Db, now = new Date(), transport?: Transport): Promise<boolean> {
  const day = tashkentDay(now);
  if (db.prepare("SELECT 1 FROM rates_asked WHERE day = ?").get(day)) return false;
  db.prepare("INSERT INTO rates_asked (day) VALUES (?)").run(day);
  try {
    const r = await readRates(day, transport);
    db.prepare("INSERT OR REPLACE INTO rates (day, body) VALUES (?, ?)").run(r.day, JSON.stringify(r.rates));
    log("rates", { status: r.day });
    for (const n of Object.values(SPANS)) {
      const want = monthsAgo(r.day, n);
      const near = rateOn(storedRates(db), want);
      // Dam olish kunlari bank oldingi kursni beradi, shuning uchun bir necha kunlik farq yetarli.
      if (near && daysApart(near.day, want) <= 4) continue;
      const past = await readRates(want, transport).catch(() => null);
      if (past) db.prepare("INSERT OR REPLACE INTO rates (day, body) VALUES (?, ?)").run(past.day, JSON.stringify(past.rates));
    }
    return true;
  } catch (e) {
    log("job_failed", { job: "rates", kind: errorKind(e) });
    return false;
  }
}
/** Shu kungi yoki undan oldingi oxirgi kurs. */
export const rateOn = (rates: Rates, day: string): RateDay | null => rates.findLast((r) => r.day <= day) ?? null;
