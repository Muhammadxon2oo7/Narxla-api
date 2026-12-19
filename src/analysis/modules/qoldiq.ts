import { knownCost } from "@/server/inputs";
import { goods, latest, none, ownSources, rough, rowOf } from "../shared";
import type { Module } from "../types";

const SOON = 7, SLOW = 90;
/** Ombordagi tovar necha kunga yetadi va unda qancha pul turibdi. */
export const qoldiq: Module = {
  id: "qoldiq",
  run(c) {
    const { t } = c;
    const columns = ["stock", "sold", "lasts", "cost", "tied"] as const;
    const list = c.products.flatMap((p) => {
      if (p.stock === null) return [];
      const cost = knownCost(p);
      return [{ p, stock: p.stock, cost, lasts: p.sold30 ? Math.floor((p.stock * 30) / p.sold30) : null, tied: cost === null ? null : cost * p.stock }];
    });
    if (list.length === 0) return none(c, { id: "qoldiq", columns: [...columns], headline: t("an.qoldiq.none"), empty: t("an.qoldiq.empty") });
    const soon = list.filter((x) => x.lasts !== null && x.lasts < SOON);
    const n = (l: typeof list) => goods(c, l.map((x) => x.p.id));
    const blind = list.filter((x) => x.p.sold30 === null);
    const tied = list.reduce((s, x) => s + (x.tied ?? 0), 0);
    const still = (x: (typeof list)[number]) => x.stock > 0 && (x.p.sold30 === 0 || (x.lasts !== null && x.lasts > SLOW));
    const slow = list.filter(still);
    const idle = slow.reduce((s, x) => s + (x.tied ?? 0), 0);
    return {
      id: "qoldiq", columns: [...columns],
      headline: [
        soon.length > 0 ? t("an.qoldiq.soon", { n: n(soon), d: SOON }) : slow.length > 0 ? t("an.qoldiq.slow", { n: n(slow), d: SLOW }) : blind.length > 0 ? t("an.qoldiq.blind", { n: n(blind) }) : t("an.qoldiq.ok"),
        // Tannarxi yozilmagan qoldiq nol so'm emas: summa ma'lum bo'lsagina aytiladi.
        soon.length === 0 && slow.length > 0 ? idle > 0 && t("an.qoldiq.idle", { sum: t.som(rough(idle)) }) : tied > 0 && t("an.qoldiq.tied", { sum: t.som(rough(tied)) }),
      ].filter(Boolean).join(" "),
      impact: null,
      rows: list.sort((a, b) => (a.lasts ?? Infinity) - (b.lasts ?? Infinity) || (b.tied ?? 0) - (a.tied ?? 0)).map((x) =>
        rowOf(x.p, x.lasts !== null && x.lasts < SOON ? "loss" : still(x) ? "attention" : null, { stock: x.stock, sold: x.p.sold30, lasts: x.lasts, cost: x.cost, tied: x.tied })),
      sources: ownSources(c),
      asOf: latest(list.map((x) => x.p.seen_at)),
      confidence: list.every((x) => x.p.sold30 !== null && x.cost !== null) ? "high" : "medium",
      assumptions: [t("an.qoldiq.a1"), ...(list.some((x) => x.cost === null) ? [t("an.skipped.sum", { n: list.filter((x) => x.cost === null).length })] : [])],
      empty: null,
    };
  },
};
