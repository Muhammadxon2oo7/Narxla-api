import { maxCost } from "@/core/calc";
import { ALIKE, brandOf, likeness, SAME } from "@/core/same";
import { searchTitle } from "@/server/offers";
import { shopName } from "@/sources/registry";
import { latest, none } from "../shared";
import type { Module, NearOffer } from "../types";
import { typical } from "./import";

const SPREAD = 1.8;
/** Siz sotadigan brendlarning bir nechta do'konda turgan, sizda yo'q tovarlari. */
export const yangi: Module = {
  id: "yangi",
  run(c) {
    const { t } = c;
    const columns = ["shops", "low", "high", "maxcost"] as const;
    const brands = [...new Set(c.products.flatMap((p) => brandOf(p.title) ?? []))];
    // Faqat bir xil brenddagilar solishtiriladi: minglab tovarda ham sahifa kutib qolmaydi.
    const mine = Map.groupBy([...new Set(c.products.flatMap((p) => [p.title, searchTitle(p)]))], brandOf);
    const groups: NearOffer[][] = [];
    for (const same of Map.groupBy(brands.length > 0 ? c.near(brands) : [], (o) => brandOf(o.title)).values()) {
      const found: NearOffer[][] = [];
      for (const o of same) {
        const g = found.find((x) => likeness(x[0]!.title, o.title) >= SAME);
        if (g) g.push(o);
        else found.push([o]);
      }
      groups.push(...found);
    }
    const found = groups.map((g) => ({ g, shops: new Set(g.map((o) => o.source)).size })).filter(({ g, shops }) => shops > 1 && Math.max(...g.map((o) => o.price)) <= SPREAD * Math.min(...g.map((o) => o.price)) && !(mine.get(brandOf(g[0]!.title)) ?? []).some((m) => likeness(m, g[0]!.title) >= ALIKE));
    if (found.length === 0) return none(c, { id: "yangi", columns: [...columns], headline: t("an.yangi.none"), empty: t(brands.length === 0 ? "an.yangi.nobrand" : "an.yangi.empty") });
    const own = typical(c);
    return {
      id: "yangi", columns: [...columns],
      headline: t("an.yangi.found", { n: found.length }),
      impact: null,
      rows: found.sort((a, b) => b.shops - a.shops || a.g[0]!.title.localeCompare(b.g[0]!.title)).slice(0, 100).map(({ g, shops }) => {
        const cheap = g.reduce((a, b) => (b.price < a.price ? b : a));
        return {
          id: String(cheap.id), product: null, url: cheap.url, title: cheap.title, note: [...new Set(g.map((o) => shopName(o.source)))].join(", "), tone: null,
          cells: { shops, low: cheap.price, high: Math.max(...g.map((o) => o.price)), maxcost: own && maxCost(own, cheap.price, c.user.margin) },
        };
      }),
      sources: [...new Set(found.flatMap((x) => x.g.map((o) => o.source)))],
      asOf: latest(found.flatMap((x) => x.g.map((o) => o.seen_at))),
      confidence: "low",
      assumptions: [t("an.yangi.a1"), t("an.yangi.a2"), t("an.yangi.a4"), ...(own ? [t("an.yangi.a3", { p: c.user.margin / 100 })] : [])],
      empty: null,
    };
  },
};
