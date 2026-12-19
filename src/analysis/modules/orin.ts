import { gapOf } from "@/core/portfolio";
import { goods, latest, marketOf, none, noteOf, raise, rowOf } from "../shared";
import type { Module } from "../types";

/** Narxim bozorda qayerda turibdi. */
export const orin: Module = {
  id: "orin",
  run(c) {
    const { t } = c;
    const columns = ["price", "low", "mid", "high", "shops", "cheaper", "gap"] as const;
    const items = new Map(c.view.items.map((i) => [i.id, i]));
    const list = marketOf(c).map((x) => ({ ...x, i: items.get(x.p.id)! }));
    const kins = list.filter((x) => x.a.kin).length;
    if (list.length === 0) return none(c, { id: "orin", columns: [...columns], headline: t("an.orin.none"), empty: t("an.orin.empty") });
    const n = (l: typeof list) => goods(c, l.map((x) => x.p.id));
    const dear = n(list.filter((x) => x.p.price > x.a.mid));
    const cheap = n(list.filter((x) => x.a.cheaper === 0 && x.p.price < x.a.low));
    const up = list.flatMap(({ i }) => (i.to !== null && i.to > i.price && i.result && i.gain !== null ? [{ now: i.result.profit, then: i.gain, sold: i.sold30 }] : []));
    const room = n(list.filter(({ i }) => i.to !== null && i.to > i.price && i.gain !== null));
    const missed = n(c.products.map((p) => ({ p })) as typeof list) - n(list);
    const thin = list.filter((x) => x.a.count < 3).length;
    return {
      id: "orin", columns: [...columns],
      headline: [dear > 0 ? t("an.orin.dear", { n: dear, m: n(list) }) : cheap > 0 ? t("an.orin.cheap", { n: cheap, m: n(list) }) : t("an.orin.even", { m: n(list) }), room > 0 && t("an.orin.room", { n: room })].filter(Boolean).join(" "),
      impact: raise(up),
      rows: list.sort((a, b) => gapOf(b.p.price, b.a.mid) - gapOf(a.p.price, a.a.mid)).map(({ p, a }) =>
        rowOf(p, p.price > a.mid ? "attention" : p.price < a.low ? "ok" : null, { price: p.price, low: a.low, mid: a.mid, high: a.high, shops: a.count, cheaper: a.cheaper, gap: gapOf(p.price, a.mid) }, noteOf(c, p, a.kin))),
      sources: [...new Set(list.flatMap((x) => x.a.from))],
      asOf: latest(list.map((x) => x.a.seen)),
      confidence: kins > 0 ? "medium" : thin === 0 ? "high" : thin * 2 <= list.length ? "medium" : "low",
      assumptions: [t("an.orin.a1"), ...(kins > 0 ? [t("an.kin.note", { n: kins })] : []), ...(thin > 0 ? [t("an.orin.a2", { n: thin })] : []), ...(up.length > 0 ? [t("an.raise")] : []), ...(missed > 0 ? [t("an.orin.a3", { n: missed })] : [])],
      empty: null,
    };
  },
};
