import { gapOf } from "@/core/portfolio";
import { dayName, signed } from "@/i18n/format";
import { GOODS, typeChange } from "@/market";
import { CCY, rateOn } from "@/market/cbu";
import { tashkentDay } from "@/tariffs";
import type { Cell, Module, Row } from "../types";

/** Valyuta kursi va bozordagi narxlar qanday o'zgargani. */
export const kurs: Module = {
  id: "kurs",
  run(c) {
    const { t, rates } = c;
    const last = rates.at(-1)!;
    const back = (months: number) => { const d = new Date(`${last.day}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - months); return rateOn(rates, tashkentDay(d)); };
    const was = { m1: back(1), m3: back(3), y1: back(12) };
    const rows: Row[] = CCY.map((x) => {
      const ch = (k: keyof typeof was): Cell => (was[k] ? gapOf(Math.round(last.rates[x] * 100), Math.round(was[k].rates[x] * 100)) : null);
      return { id: x, product: null, url: null, title: x, note: t(`an.ccy.${x}`), tone: null, cells: { rate: Math.round(last.rates[x]), m1: ch("m1"), m3: ch("m3"), y1: ch("y1") } };
    });
    const goods = typeChange(c.market, GOODS, t.lang);
    if (goods) rows.push({ id: "bozor", product: null, url: null, title: goods.name, note: t("an.kurs.siat"), tone: null, cells: { rate: null, m1: goods.month, m3: null, y1: goods.year } });
    const usd = rows[0]!.cells.y1 as number | null;
    return {
      id: "kurs", columns: ["rate", "m1", "m3", "y1"],
      headline: usd !== null && goods ? t("an.kurs.both", { a: signed(usd), b: signed(goods.year) }) : t("an.kurs.now", { rate: t.som(Math.round(last.rates.USD)) }),
      impact: null, rows, sources: ["cbu", "siat"], asOf: last.day, confidence: "high",
      assumptions: [...(was.m1 && was.m3 && was.y1 ? [t("an.kurs.days", { a: dayName(t.lang, was.m1.day, true), b: dayName(t.lang, was.m3.day, true), c: dayName(t.lang, was.y1.day, true) })] : []), t("an.kurs.a1"), t("an.kurs.a2")], empty: null,
    };
  },
};
