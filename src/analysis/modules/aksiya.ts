import { FAR } from "@/core/effort";
import { comparePrices, maxDiscount } from "@/core/scenarios";
import { atMost, goods, inputsOf, latest, none, ownSources, rowOf } from "../shared";
import type { Module } from "../types";

/** Aksiyaga kirsam foyda qoladimi va eng ko'pi bilan qancha chegirma qilsam bo'ladi. */
export const aksiya: Module = {
  id: "aksiya",
  run(c) {
    const { t } = c;
    const columns = ["price", "profit", "promo", "promoProfit", "times", "maxoff"] as const;
    const list = c.products.flatMap((p) => {
      const i = inputsOf(c, p);
      if (!i) return [];
      const deal = p.promo_until && Date.parse(p.promo_until) > c.now.getTime() && p.promo_price ? comparePrices(i, p.price, p.promo_price) : null;
      return [{ p, deal, i, now: comparePrices(i, p.price, p.price).before.profit }];
    });
    if (list.length === 0) return none(c, { id: "aksiya", columns: [...columns], headline: t("an.need.cost"), empty: t("an.need.cost.text"), ask: "cost" });
    const deals = list.filter((x) => x.deal);
    const n = (l: typeof list) => goods(c, l.map((x) => x.p.id));
    const bad = deals.filter((x) => x.deal!.after.profit < 0);
    // Zarar yo'q, lekin avvalgi foyda uchun sotuv bir necha barobar oshishi kerak.
    const poor = (d: (typeof deals)[number]["deal"]) => d!.after.profit >= 0 && d!.salesTimes10 !== null && d!.salesTimes10 >= FAR * 10;
    const weak = deals.filter((x) => poor(x.deal));
    return {
      id: "aksiya", columns: [...columns],
      headline: deals.length === 0 ? t("an.aksiya.no") : bad.length > 0 ? t("an.aksiya.bad", { n: n(deals), b: n(bad) }) : weak.length > 0 ? t("an.aksiya.weak", { n: n(deals), b: n(weak), k: FAR }) : t("an.aksiya.good", { n: n(deals) }),
      impact: atMost("risk", bad.reduce((s, x) => s - x.deal!.after.profit * (x.p.sold30 ?? 0), 0)),
      rows: list.sort((a, b) => Number(Boolean(b.deal)) - Number(Boolean(a.deal)) || (a.deal?.after.profit ?? a.now) - (b.deal?.after.profit ?? b.now)).map(({ p, deal, i, now }) =>
        rowOf(p, deal ? (poor(deal) ? "attention" : deal.verdict) : null, { price: p.price, profit: now, promo: deal ? p.promo_price : null, promoProfit: deal?.after.profit ?? null, times: deal?.salesTimes10 ?? null, maxoff: maxDiscount(i, p.price) })),
      sources: [...ownSources(c), "fees", "tax"],
      asOf: latest(c.products.map((p) => p.seen_at)),
      confidence: "medium",
      assumptions: [t("an.aksiya.a1"), t("an.costs"), ...(list.length < c.products.length ? [t("an.skipped", { n: c.products.length - list.length })] : [])],
      empty: null,
    };
  },
};
