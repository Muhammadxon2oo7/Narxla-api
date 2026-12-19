import { gapOf } from "@/core/portfolio";
import { latest, none } from "../shared";
import type { Module } from "../types";

export const ENOUGH_DAYS = 28, ENOUGH_SOLD = 60;
/** Qaysi kuni ko'proq sotiladi. Ma'lumot kam bo'lsa, xulosa chiqarmaydi. */
export const hafta: Module = {
  id: "hafta",
  run(c) {
    const { t } = c;
    const columns = ["perday", "versus", "sample"] as const;
    const live = new Set(c.products.filter((p) => p.marketplace === "uzum" && !p.by_hand).map((p) => p.shop_id));
    const readBy = Map.groupBy(c.read.filter((r) => live.has(r.shop_id)), (r) => r.day);
    const days = [...readBy].filter(([, r]) => new Set(r.map((x) => x.shop_id)).size === live.size).map(([d]) => d);
    const soldOn = new Map<string, number>();
    for (const s of c.sales) soldOn.set(s.day, (soldOn.get(s.day) ?? 0) + s.sold);
    const all = days.reduce((s, d) => s + (soldOn.get(d) ?? 0), 0);
    const base = { id: "hafta" as const, columns: [...columns], sources: ["uzum-api"], asOf: latest(days) };
    if (live.size === 0) return none(c, { ...base, headline: t("an.hafta.none"), empty: t("an.hafta.key") });
    if (days.length < ENOUGH_DAYS || all < ENOUGH_SOLD) return none(c, { ...base, headline: t("an.hafta.few"), empty: t("an.hafta.few.text", { d: days.length, s: all, dd: ENOUGH_DAYS, ss: ENOUGH_SOLD }) });
    const mean = all / days.length;
    const week = Array.from({ length: 7 }, (_, k) => {
      const own = days.filter((d) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7 === k);
      return { k, n: own.length, avg: own.length === 0 ? null : own.reduce((s, d) => s + (soldOn.get(d) ?? 0), 0) / own.length };
    });
    const best = week.reduce((a, b) => ((b.avg ?? -1) > (a.avg ?? -1) ? b : a));
    const top = best.avg ?? 0;
    const clear = top >= mean * 1.2;
    const name = (k: number) => t(`an.hafta.d${k}` as "an.hafta.d0");
    const ten = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
    return {
      ...base,
      headline: clear ? t("an.hafta.best", { day: name(best.k), a: ten(top), b: ten(mean) }) : t("an.hafta.flat"),
      impact: null,
      rows: week.map((w) => ({ id: String(w.k), product: null, url: null, title: name(w.k), note: null, tone: clear && w.k === best.k ? "ok" as const : null, cells: { perday: w.avg === null ? null : Math.round(w.avg * 10), versus: w.avg === null ? null : gapOf(Math.round(w.avg * 100), Math.round(mean * 100)), sample: w.n } })),
      confidence: days.length >= 56 && all >= 300 ? "medium" : "low",
      assumptions: [t("an.hafta.a1"), t("an.hafta.a2")],
      empty: null,
    };
  },
};
