import { evidence, findings, type Findings, type Signs } from "@/core/factors";
import type { Product } from "@/db/repo";
import { factorLine } from "@/i18n/factor";
import { num } from "@/i18n/format";
import { latest, none, rowOf, total } from "../shared";
import type { Context, Module } from "../types";

interface Group { p: Product; found: Findings; own: Signs | null; orders: number | null; at: string; from: string }

/** O'xshashlari topilmagan tovarda (masalan, jadvaldan qo'shilganida) shu tovarni sotayotganlarning sahifalari olinadi. */
function sameGoods(c: Context, p: Product): Group | null {
  const list = c.rivals.filter((r) => r.product_id === p.id && r.in_stock === 1).flatMap((r) => {
    const d = c.demand(r);
    return d?.orders ? [{ at: r.seen_at, s: { price: r.price, orders: d.orders, week: d.week ?? null, reviews: d.reviews ?? null, rating: d.rating ?? null, photos: null, kinds: 1, out: 0 } satisfies Signs }] : [];
  });
  if (list.length === 0) return null;
  const own: Signs = { price: p.price, orders: null, week: null, reviews: null, rating: p.rating ?? null, photos: null, kinds: 1, out: 0 };
  return { p, found: findings(own, list.map((x) => x.s)), own: null, orders: null, at: latest(list.map((x) => x.at))!, from: "uzum" };
}

/** Sotuvga nima xalaqit beryapti: har tovar shu bo'limdagi o'xshashlari bilan omilma-omil solishtiriladi. */
export const omil: Module = {
  id: "omil",
  run(c) {
    const { t } = c;
    const columns = ["first", "place", "ownOrders", "kinOrders", "price", "kinPrice", "sold"] as const;
    const groups = [...Map.groupBy(c.products, (p) => `${p.shop_id}:${p.external_product}`).values()];
    const list = groups.flatMap((kinds): (Group & { sold: number | null })[] => {
      const p = kinds[0]!;
      const v = c.kin(p);
      const g = v && v.found.leaders > 0 ? { p, found: v.found, own: v.own, orders: v.own?.orders ?? null, at: latest(v.list.map((o) => o.seen_at))!, from: "uzum" } : sameGoods(c, p);
      return g && g.found.leaders > 0 ? [{ ...g, sold: total(kinds.map((k) => k.sold30)) }] : [];
    });
    if (list.length === 0) return none(c, { id: "omil", columns: [...columns], headline: t("an.omil.none"), empty: t("an.omil.empty") });
    const weak = list.filter((g) => g.found.first !== null);
    // Eng ko'p uchraydigan kamchilik javobning o'zida aytiladi.
    const [most, times] = [...Map.groupBy(weak, (g) => g.found.first!)].map(([id, l]) => [id, l.length] as const).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    const proofs = evidence(list.map((g) => g.found)).filter((e) => e.groups >= 3);
    return {
      id: "omil", columns: [...columns],
      headline: most === null ? t("an.omil.fine", { m: list.length }) : t("an.omil.some", { n: weak.length, m: list.length, what: t(`fx.short.${most}`), k: times }),
      impact: null,
      rows: list.sort((a, b) => Number(a.found.first === null) - Number(b.found.first === null) || (b.sold ?? 0) - (a.sold ?? 0)).map((g) => {
        const first = g.found.factors.find((f) => f.id === g.found.first);
        return rowOf(g.p, first ? "attention" : "ok", {
          first: first ? factorLine(t, first) : t(g.found.leads ? "fx.cell.leads" : "fx.cell.fine"), place: g.found.place === null ? null : t("fx.place", { n: num(g.found.place), m: num(g.found.known + 1) }),
          ownOrders: g.orders, kinOrders: g.found.topOrders, price: g.p.price, kinPrice: g.found.factors.find((f) => f.id === "price")?.top ?? null,
          sold: g.sold,
        }, null);
      }),
      sources: ["uzum", ...(list.some((g) => g.own) ? ["uzum-api"] : [])],
      asOf: latest(list.map((g) => g.at)),
      confidence: "medium",
      assumptions: [
        ...proofs.map((e) => t("an.omil.proof", { what: t(`fx.better.${e.id as "price" | "rating" | "photos" | "kinds"}`), n: e.proven, m: e.groups })),
        t("an.omil.a1"), t("an.omil.a2"), t("an.omil.a3"), t("an.omil.a4"),
        ...(list.length < groups.length ? [t("an.omil.a5", { n: groups.length - list.length })] : []),
      ],
      empty: null,
    };
  },
};
