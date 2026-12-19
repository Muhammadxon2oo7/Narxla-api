import { gapOf } from "@/core/portfolio";
import { dayName, signed } from "@/i18n/format";
import { GOODS, typeChange } from "@/market";
import { CCY, daysApart, monthsAgo, rateOn, SPANS } from "@/market/cbu";
import type { Cell, Module, Row } from "../types";

/** Valyuta kursi va bozordagi narxlar qanday o'zgargani. */
export const kurs: Module = {
  id: "kurs",
  run(c) {
    const { t, rates } = c;
    const last = rates.at(-1)!;
    // Kerakli kunga yaqin kurs bo'lmasa, boshqa oraliqdagi o'zgarish "bir oyda" deb yozilmaydi.
    const back = (months: number) => { const want = monthsAgo(last.day, months); const r = rateOn(rates, want); return r && daysApart(r.day, want) <= 10 ? r : null; };
    const was = { m1: back(SPANS.m1), m3: back(SPANS.m3), y1: back(SPANS.y1) };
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
