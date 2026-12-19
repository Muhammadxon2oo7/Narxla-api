import { knownCost } from "@/server/inputs";
import { maxCost } from "@/core/calc";
import { goods, inputsOf, latest, marketOf, none, noteOf, ownSources, raise, rowOf } from "../shared";
import type { Module } from "../types";

/** Bozordagi narxda sotib, xohlagan foyda qolishi uchun tovarni eng ko'pi bilan qanchadan olish kerak. */
export const xarid: Module = {
  id: "xarid",
  run(c) {
    const { t } = c;
    const columns = ["cost", "maxcost", "room", "mid", "shops", "sold"] as const;
    const list = marketOf(c).flatMap(({ p, a, sold }) => {
      const i = inputsOf(c, { ...p, cost: p.cost ?? p.uzum_cost ?? 0 });
      if (!i) return [];
      return [{ p, a, sold, cost: knownCost(p), most: maxCost(i, a.mid, c.user.margin) }];
    });
    if (list.length === 0) return none(c, { id: "xarid", columns: [...columns], headline: t("an.xarid.none"), empty: t("an.orin.empty") });
    const over = list.filter((x) => x.cost !== null && (x.most === null || x.cost > x.most));
    const known = list.filter((x) => x.cost !== null);
    const room = (x: (typeof list)[number]) => (x.cost === null || x.most === null ? null : x.most - x.cost);
    return {
      id: "xarid", columns: [...columns],
      headline: over.length > 0 ? t("an.xarid.over", { n: goods(c, over.map((x) => x.p.id)), p: c.user.margin / 100 }) : known.length === 0 ? t("an.xarid.nocost") : t("an.xarid.ok", { n: goods(c, known.map((x) => x.p.id)), p: c.user.margin / 100 }),
      // Arzonroq topilsa, farqning o'zi har sotuvda qoladi.
      impact: raise(over.flatMap((x) => (x.most === null ? [] : [{ now: 0, then: x.cost! - x.most, sold: x.sold }]))),
      rows: list.sort((a, b) => (room(a) ?? Infinity) - (room(b) ?? Infinity)).map((x) =>
        rowOf(x.p, x.cost !== null && (x.most === null || x.cost > x.most) ? "attention" : null, { cost: x.cost, maxcost: x.most, room: room(x), mid: x.a.mid, shops: x.a.count, sold: x.sold }, noteOf(c, x.p, x.a.kin))),
      sources: [...new Set([...ownSources(c), ...list.flatMap((x) => x.a.from), "fees", "tax"])],
      asOf: latest(list.map((x) => x.a.seen)),
      confidence: list.every((x) => x.a.count >= 3) ? "medium" : "low",
      assumptions: [t("an.xarid.a1", { p: c.user.margin / 100 }), ...(list.some((x) => x.a.kin) ? [t("an.kin.note", { n: list.filter((x) => x.a.kin).length })] : []), t("an.xarid.a2"), t("an.costs"), ...(known.length > 0 && known.length < list.length ? [t("an.skipped", { n: list.length - known.length })] : [])],
      empty: null,
    };
  },
};
