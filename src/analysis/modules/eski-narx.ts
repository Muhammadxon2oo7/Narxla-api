import { WINDOW_DAYS } from "@/core/oldPrice";
import { gapOf } from "@/core/portfolio";
import { oldPriceOf } from "@/server/board";
import { goods, latest, none, ownSources, rowOf } from "../shared";
import type { Module } from "../types";

/** Chizilgan "eski narx" oxirgi 30 kundagi eng past narxdan baland emasmi. */
export const eskiNarx: Module = {
  id: "eski-narx",
  run(c) {
    const { t } = c;
    const columns = ["old", "price", "off", "lowest", "daysSeen", "verdict"] as const;
    const list = c.products.flatMap((p) => (p.old_price !== null && p.old_price > p.price ? [{ p, old: p.old_price, k: oldPriceOf(p, c.history(p.id)) }] : []));
    if (list.length === 0) return none(c, { id: "eski-narx", columns: [...columns], headline: t("an.eski.none"), empty: t("an.eski.empty"), sources: [...ownSources(c), "discount"], confidence: "high" });
    const n = (l: typeof list) => goods(c, l.map((x) => x.p.id));
    const bad = n(list.filter((x) => x.k.status === "too_high"));
    const open = n(list.filter((x) => x.k.status !== "too_high" && x.k.status !== "fits"));
    return {
      id: "eski-narx", columns: [...columns],
      headline: bad > 0 ? t("an.eski.bad", { n: bad }) : open > 0 ? t("an.eski.open", { n: open }) : t("an.eski.ok", { n: n(list) }),
      impact: null,
      rows: list.sort((a, b) => Number(b.k.status === "too_high") - Number(a.k.status === "too_high")).map(({ p, old, k }) =>
        rowOf(p, k.status === "too_high" ? "loss" : k.status === "fits" ? "ok" : "attention", {
          old, price: p.price, off: -gapOf(p.price, old), lowest: k.lowest, daysSeen: Math.min(k.daysSeen, WINDOW_DAYS),
          verdict: t(k.status === "too_high" ? "an.eski.v.high" : k.status === "fits" ? "an.eski.v.fits" : k.status === "fits_so_far" ? "an.eski.v.soon" : "an.eski.v.open"),
        })),
      sources: [...ownSources(c), "discount"],
      asOf: latest(c.products.map((p) => p.seen_at)),
      confidence: open === 0 ? "high" : "medium",
      assumptions: [t("an.eski.a1"), t("an.law")],
      empty: null,
    };
  },
};
