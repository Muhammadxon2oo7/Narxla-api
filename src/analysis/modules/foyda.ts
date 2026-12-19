import { knownCost } from "@/server/inputs";
import { goods, inputsOf, latest, none, ownSources, raise, rough, rowOf } from "../shared";
import { breakdown } from "@/core/calc";
import type { Module } from "../types";

/** Har sotuvdan nima qoladi va qaysi tovar pul olib ketyapti. */
export const foyda: Module = {
  id: "foyda",
  run(c) {
    const { t } = c;
    const columns = ["price", "cost", "profit", "margin", "floor", "sold", "left30"] as const;
    const byId = new Map(c.products.map((p) => [p.id, p]));
    const list = c.view.items.flatMap((i) => (i.result ? [{ i, p: byId.get(i.id)!, b: i.result }] : []));
    const skipped = c.products.length - list.length;
    if (list.length === 0) return none(c, { id: "foyda", columns: [...columns], headline: t("an.need.cost"), empty: t("an.need.cost.text"), ask: "cost" });
    const loss = list.filter((x) => x.i.state === "loss");
    const n = (l: typeof list) => goods(c, l.map((x) => x.i.id));
    const thin = n(list.filter((x) => x.i.state === "attention"));
    const gone = loss.reduce((s, x) => s - x.b.profit * (x.i.sold30 ?? 0), 0);
    const fixes = loss.flatMap((x) => {
      const price = x.i.to ?? x.i.floor;
      const inputs = inputsOf(c, x.p);
      return price === null || !inputs ? [] : [{ now: x.b.profit, then: breakdown(inputs, price).profit, sold: x.i.sold30 }];
    });
    return {
      id: "foyda", columns: [...columns],
      headline: loss.length > 0 ? (gone > 0 ? t("an.foyda.loss", { n: n(loss), sum: t.som(rough(gone)) }) : t("an.foyda.loss0", { n: n(loss) })) : thin > 0 ? t("an.foyda.thin", { n: thin }) : t("an.foyda.ok", { n: n(list) }),
      impact: raise(fixes),
      rows: list.map(({ i, p, b }) => rowOf(p, i.state === "unknown" || i.state === "ok" ? null : i.state, { price: i.price, cost: knownCost(p), profit: b.profit, margin: b.margin, floor: i.floor, sold: i.sold30, left30: i.sold30 === null ? null : b.profit * i.sold30 })),
      sources: [...ownSources(c), "fees", "tax"],
      asOf: latest(c.products.map((p) => p.seen_at)),
      confidence: list.some((x) => x.i.approximate) ? "medium" : "high",
      assumptions: [t("an.costs"), ...(fixes.length > 0 ? [t("an.raise")] : []), ...(skipped > 0 ? [t("an.skipped", { n: skipped })] : [])],
      empty: null,
    };
  },
};
