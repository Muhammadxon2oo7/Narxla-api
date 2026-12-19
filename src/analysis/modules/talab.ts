import { isFresh } from "@/core/advice";
import { gapOf } from "@/core/portfolio";
import type { Product } from "@/db/repo";
import { rivalLabel } from "@/server/rival-shop";
import { asPrice } from "@/server/watch";
import { SOURCES } from "@/sources/registry";
import { DAY, latest, none, rivalSource, rowOf, total } from "../shared";
import type { Context, Module } from "../types";

interface Seller { name: string; price: number; orders: number; week: number | null; rating: number | null; at: string; from: string }
/** Shu tovarni sotayotganlar ichida buyurtma soni sahifasida yozilganlari. Faqat sotuvda turgani va 72 soat ichida ko'rilgani. */
function sellers(c: Context, p: Product): Seller[] {
  const now = c.now.getTime();
  return [
    ...c.rivals.filter((r) => r.product_id === p.id && r.in_stock === 1 && isFresh(asPrice(r), now)).flatMap((r): Seller[] => {
      const d = c.demand(r);
      return d?.orders ? [{ name: rivalLabel(r), price: r.price, orders: d.orders, week: d.week ?? null, rating: d.rating ?? null, at: r.seen_at, from: rivalSource(r) }] : [];
    }),
    ...c.offers(p).flatMap((o): Seller[] => (o.same && !o.odd && o.inStock && o.orders && now - Date.parse(o.seen_at) <= 3 * DAY ? [{ name: o.shop, price: o.price, orders: o.orders, week: o.week ?? null, rating: o.rating ?? null, at: o.seen_at, from: o.source ?? SOURCES.find((s) => s.name === o.shop)?.id ?? "hand" }] : [])),
  ];
}

/** Aynan shu tovar topilmasa, shu bo'limdagi o'xshashlaridan eng ko'p buyurtma olgani. Qatorida shunday deb yoziladi. */
function alike(c: Context, p: Product): Seller[] {
  const o = c.kin(p)?.list.find((x) => x.orders);
  return o ? [{ name: o.shop, price: o.price, orders: o.orders!, week: o.week, rating: o.rating, at: o.seen_at, from: "uzum" }] : [];
}

/** Xaridor kimdan olyapti: eng ko'p buyurtma olgan sotuvchi va uning narxi. Bitta tovarning hamma turi bitta qator. */
export const talab: Module = {
  id: "talab",
  run(c) {
    const { t } = c;
    const columns = ["leader", "orders", "week", "stars", "leaderPrice", "price", "gap", "ownOrders", "soldAll"] as const;
    const groups = Map.groupBy(c.products, (p) => `${p.shop_id}:${p.external_product}`);
    const list = [...groups.values()].flatMap((kinds) => {
      const cheap = kinds.reduce((a, b) => (b.price < a.price ? b : a));
      const same = kinds.flatMap((p) => sellers(c, p).map((s) => ({ p, s, kin: false }))).sort((a, b) => b.s.orders - a.s.orders || a.s.price - b.s.price)[0];
      const top = same ?? alike(c, cheap).map((s) => ({ p: cheap, s, kin: true }))[0];
      return top ? [{ ...top, own: total(kinds.map((p) => p.sold_all)), page: c.kin(cheap)?.own?.orders ?? null }] : [];
    });
    if (list.length === 0) return none(c, { id: "talab", columns: [...columns], headline: t("an.talab.none"), empty: t("an.talab.empty") });
    const kins = list.filter((x) => x.kin).length;
    const dearer = list.filter(({ p, s }) => s.price >= p.price).length;
    return {
      id: "talab", columns: [...columns],
      headline: dearer === 0 ? t("an.talab.cheap", { m: list.length }) : dearer === list.length ? t("an.talab.all", { m: list.length }) : t("an.talab.some", { n: dearer, m: list.length }),
      impact: null,
      rows: list.sort((a, b) => b.s.orders - a.s.orders).map(({ p, s, own, page, kin }) => ({
        ...rowOf(p, s.price < p.price ? "attention" : "ok", { leader: s.name, orders: s.orders, week: s.week, stars: s.rating, leaderPrice: s.price, price: p.price, gap: gapOf(p.price, s.price), ownOrders: page, soldAll: own }), ...(kin && { note: t("an.talab.kin") }),
      })),
      sources: [...new Set(list.map((x) => x.s.from))],
      asOf: latest(list.map((x) => x.s.at)),
      confidence: "medium",
      assumptions: [t("an.talab.a1"), t("an.talab.a2"), t("an.talab.a3"), ...(kins > 0 ? [t("an.talab.a5", { n: kins })] : []), ...(list.length < groups.size ? [t("an.talab.a4", { n: groups.size - list.length })] : [])],
      empty: null,
    };
  },
};
