import { suggest } from "@/core/scenarios";
import { DUTIES, landed, LANDED_KEYS } from "@/core/landed";
import { MAX_SOM } from "@/core/money";
import { dayName, num, pct } from "@/i18n/format";
import { CCY, type Ccy } from "@/market/cbu";
import { inputsOf, none } from "../shared";
import type { Context, Field, Module, Row } from "../types";

const numberOf = (v: string | undefined, whole = false): number | null => {
  const s = (v ?? "").replace(/[\s\u00A0]/g, "").replace(",", ".");
  return (whole ? /^\d{1,9}$/ : /^\d{1,9}(\.\d{1,4})?$/).test(s) ? Number(s) : null;
};
/** Do'kondagi o'rtacha komissiya va yetkazish: yangi tovarning o'ziniki hali noma'lum. */
export function typical(c: Context) {
  const list = c.products.flatMap((p) => inputsOf(c, { ...p, cost: p.cost ?? 1 }) ?? []).sort((a, b) => a.commission - b.commission);
  return list[Math.floor(list.length / 2)] ?? null;
}

/** Chetdan olib kelinsa, bittasi qanchaga tushadi: narxi, yo'li, boji, soliqlari. */
export const chetdan: Module = {
  id: "import",
  run(c) {
    const { t, params: v } = c;
    const ccy: Ccy = CCY.find((x) => x === v.val) ?? "CNY";
    const duty = DUTIES.find((d) => d.id === v.tur) ?? DUTIES[0]!;
    const proof = v.hujjat !== "yoq";
    const fields: Field[] = [
      { id: "val", kind: "choice", label: t("an.im.ccy"), value: ccy, options: CCY.map((x) => ({ value: x, label: x })) },
      { id: "narx", kind: "number", label: t("an.im.price"), value: v.narx ?? "" },
      { id: "soni", kind: "number", label: t("an.im.count"), value: v.soni ?? "" },
      { id: "yol", kind: "number", label: t("an.im.freight"), value: v.yol ?? "", hint: t("an.im.freight.hint") },
      { id: "kg", kind: "number", label: t("an.im.kg"), value: v.kg ?? "", hint: t("an.im.kg.hint") },
      { id: "tur", kind: "choice", label: t("an.im.type"), value: duty.id, options: DUTIES.map((d) => ({ value: d.id, label: `${t(`an.im.t.${d.id}` as "an.im.t.phone")}, ${pct(d.rate)}` })) },
      { id: "hujjat", kind: "choice", label: t("an.im.proof"), value: proof ? "bor" : "yoq", options: [{ value: "bor", label: t("an.im.proof.yes") }, { value: "yoq", label: t("an.im.proof.no") }] },
      { id: "ichki", kind: "number", label: t("an.im.local"), value: v.ichki ?? "" },
    ];
    const day = c.rates.at(-1)!;
    const [price, count] = [numberOf(v.narx), numberOf(v.soni, true)];
    const base = { id: "import" as const, columns: ["sum", "share"] as ("sum" | "share")[], fields, sources: ["cbu", "customs"], asOf: day.day };
    if (price === null || count === null) return none(c, { ...base, headline: t("an.im.ask"), empty: t("an.im.ask.text") });
    const local = Math.min(numberOf(v.ichki, true) ?? 0, MAX_SOM);
    const made = landed({ rate: day.rates[ccy], usd: day.rates.USD, price, count, freight: numberOf(v.yol) ?? 0, kg: numberOf(v.kg) ?? 0, duty, proof, local });
    if (!made) return none(c, { ...base, headline: t("an.im.bad"), empty: t(duty.min?.per === "kg" && !numberOf(v.kg) ? "an.im.bad.kg" : "an.im.bad.text") });
    const line = (id: string, title: string, sum: number, note: string | null = null): Row => ({ id, product: null, url: null, title, note, tone: null, cells: { sum, share: Math.round((sum * 1_000) / made.total) * 10 } });
    const rows = LANDED_KEYS.map((k) => line(k, t(`an.im.p.${k}`), made.parts[k], k === "goods" ? `${num(count)} × ${String(price).replace(".", ",")} ${ccy}` : null));
    const own = typical(c);
    const sell = own && suggest({ ...own, cost: made.each }, c.user.margin);
    return {
      ...base,
      headline: sell ? t("an.im.done.sell", { each: t.som(made.each), p: sell.margin / 100, sell: t.som(sell.price) }) : t("an.im.done", { each: t.som(made.each) }),
      impact: null,
      rows: [...rows, { ...line("total", t("an.im.p.total"), made.total), tone: null }],
      confidence: "medium",
      assumptions: [
        t("an.im.a.rate", { ccy, rate: t.som(Math.round(day.rates[ccy])), day: dayName(t.lang, day.day) }), t("an.im.a.duty"), t("an.im.a.vat"), ...(sell ? [t("an.im.a.sell")] : []), t("an.law"),
      ],
      empty: null,
    };
  },
};
