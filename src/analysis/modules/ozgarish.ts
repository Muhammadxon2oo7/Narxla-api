import { isFresh } from "@/core/advice";
import { gapOf } from "@/core/portfolio";
import type { Rival } from "@/db/repo";
import { rivalLabel } from "@/server/rival-shop";
import { asPrice } from "@/server/watch";
import { atMost, DAY, latest, none, rivalSource } from "../shared";
import type { Module } from "../types";

const DAYS = 14;
/** Raqobatchilar oxirgi 14 kunda nimani o'zgartirdi. */
export const ozgarish: Module = {
  id: "ozgarish",
  run(c) {
    const { t } = c;
    const columns = ["was", "now", "change", "price", "gap", "when"] as const;
    const byId = new Map(c.view.items.map((i) => [i.id, i]));
    const moved = c.rivals.flatMap((r) => {
      const i = byId.get(r.product_id);
      return i && r.prev !== null && r.prev !== r.price && r.changed_at && c.now.getTime() - Date.parse(r.changed_at) <= DAYS * DAY ? [{ r, i, was: r.prev, at: r.changed_at }] : [];
    });
    if (c.rivals.length === 0) return none(c, { id: "ozgarish", columns: [...columns], headline: t("an.ozgarish.none"), empty: t("an.ozgarish.empty") });
    const down = moved.filter((m) => m.r.price < m.was).length;
    const live = (r: Rival) => r.in_stock === 1 && isFresh(asPrice(r), c.now.getTime());
    // Arzonlashib, sizdan ham tushib ketgani: shu tovarning foydasi xavf ostida. Bir tovar bir marta sanaladi.
    const under = new Map(moved.filter((m) => live(m.r) && m.r.price < m.was && m.r.price < m.i.price).map((m) => [m.i.id, m.i]));
    return {
      id: "ozgarish", columns: [...columns],
      headline: moved.length === 0 ? t("an.ozgarish.calm") : t("an.ozgarish.moved", { a: down, b: moved.length - down, d: DAYS }),
      impact: atMost("risk", [...under.values()].reduce((s, i) => s + Math.max(0, i.result?.profit ?? 0) * (i.sold30 ?? 0), 0)),
      rows: moved.sort((a, b) => (a.at < b.at ? 1 : -1)).map(({ r, i, was, at }) => ({
        id: String(r.id), product: i.id, url: r.url, title: i.title, note: rivalLabel(r), tone: live(r) && r.price < was && r.price < i.price ? "attention" as const : null,
        cells: { was, now: r.price, change: gapOf(r.price, was), price: i.price, gap: gapOf(i.price, r.price), when: at },
      })),
      sources: [...new Set(c.rivals.map(rivalSource))],
      asOf: latest(c.rivals.map((r) => r.seen_at)),
      confidence: c.rivals.every(live) ? "high" : "medium",
      assumptions: [t("an.ozgarish.a1"), ...(under.size > 0 ? [t("an.risk")] : [])],
      empty: moved.length === 0 ? t("an.ozgarish.still") : null,
    };
  },
};
