import { commonTitle } from "@/collect/peers";
import { offersAt, marketDb, peersFor, type MarketDb, type OfferRow } from "@/collect/store";
import { comparable, evidence, findings, FACTORS, middle, type Factor, type FactorId, type Findings, type Signs } from "@/core/factors";
import { isFarPrice } from "@/core/match";
import { gapOf } from "@/core/portfolio";
import type { Product } from "@/db/repo";
import { enabled } from "@/sources/registry";
import { errorKind, log } from "./log";
import type { OfferView } from "./offers";
import { inMarket } from "./rival-shop";

/** Shu bo'limdagi o'xshash tovar: aynan shu tovar emas, lekin xaridor ikkalasini yonma-yon ko'radi. */
export type KinOffer = Omit<OfferView, keyof Signs> & Signs & { image: string | null };
export interface KinView {
  /** O'z sahifasida yozilgani. Sahifasi ochiq ro'yxatda topilmasa null. */
  own: (Signs & { image: string | null; url: string; seen_at: string; category: string | null }) | null;
  /** Hali qidirilmagan bo'lsa false: "topilmadi" deyilmaydi. */
  looked: boolean;
  list: KinOffer[];
  found: Findings;
}
/** O'xshashlar uch kunda bir o'qiladi. Bundan eskisi solishtirishga kirmaydi. */
const FRESH = 7 * 86_400_000;

/** Bitta sahifa, hamma turi bilan. Narxi sotuvda turgan eng arzon turiniki. */
function signs(offers: OfferRow[]): Signs {
  const o = offers[0]!;
  // Uzum birinchi buyurtmagacha sonni ham, sharhni ham yozmaydi. Sahifa to'liq o'qilgan bo'lsa (rasmi sanalgan), bu nol degani.
  const orders = o.orders ?? (o.photos !== null && o.reviews === null ? 0 : null);
  return { price: o.price, orders, week: o.week, reviews: o.reviews, rating: o.rating, photos: o.photos, kinds: offers.length, out: offers.filter((x) => !x.inStock).length };
}
/** Bir odamning hamma tovari uchun: o'z sahifalari va do'konlari bitta marta o'qiladi. */
export function kinReader(products: Pick<Product, "marketplace" | "external_product">[], now = new Date(), market: () => MarketDb = marketDb) {
  const seen = new Map<number, KinView | null>();
  let sellers: Set<string> | null = null;
  return (p: Pick<Product, "marketplace" | "external_product" | "price" | "sold_all" | "rating">): KinView | null => {
    if (p.marketplace !== "uzum" || !enabled("uzum")) return null;
    const id = p.external_product;
    if (seen.has(id)) return seen.get(id)!;
    try {
      const db = market();
      const fresh = (o: OfferRow) => now.getTime() - Date.parse(o.seen_at) <= FRESH;
      // Bitta odamning boshqa do'konidagi tovari unga raqobatchi emas.
      sellers ??= new Set([...new Set(products.filter((x) => x.marketplace === "uzum").map((x) => x.external_product))].flatMap((x) => offersAt(db, x).slice(0, 1).flatMap((o) => (o.seller ? [o.seller.toLowerCase()] : []))));
      const page = offersAt(db, id).filter(fresh);
      const { looked, list } = peersFor(db, id);
      const own: Signs = page.length > 0 ? signs(page) : { price: p.price, orders: null, week: null, reviews: null, rating: p.rating ?? null, photos: null, kinds: 1, out: 0 };
      const kin = list.flatMap(({ near, offers }): KinOffer[] => {
        const kinds = offers.filter(fresh);
        const o = kinds[0];
        if (!o || !o.inStock || (o.seller && sellers!.has(o.seller.toLowerCase()))) return [];
        return [{ ...signs(kinds), id: o.id, shop: o.seller ? inMarket(o.seller) : "Uzum Market", source: "uzum", key: (o.seller ?? "").toLowerCase(), title: commonTitle(kinds.map((x) => x.title)), image: kinds.find((x) => x.image)?.image ?? null, url: o.url.split("?")[0]!, inStock: true, seen_at: o.seen_at, score: near, same: false, odd: isFarPrice(own.price, o.price), watched: false }];
      });
      const close = comparable(own, kin).sort((a, b) => (b.orders ?? -1) - (a.orders ?? -1) || b.score - a.score);
      const view: KinView = { own: page.length > 0 ? { ...own, image: page.find((x) => x.image)?.image ?? null, url: page[0]!.url.split("?")[0]!, seen_at: page[0]!.seen_at, category: page[0]!.category } : null, looked: looked !== null, list: close, found: findings(own, close) };
      seen.set(id, view);
      return view;
    } catch (e) {
      log("job_failed", { job: "offers", kind: errorKind(e) });
      return null;
    }
  };
}
export type KinReader = ReturnType<typeof kinReader>;

/** Ro'yxat va bosh sahifa uchun qisqasi. `few`: o'xshashi kam, o'rtadagi narxi ko'rsatiladi, lekin xulosa chiqarilmaydi. */
export interface KinBrief { price: number; few: number | null; known: number; place: number | null; orders: number | null; factor: Factor | null; seen: string }
export function kinBrief(v: KinView | null): KinBrief | null {
  const price = v?.found.factors.find((f) => f.id === "price")?.top;
  if (!v || v.list.length === 0) return null;
  const seen = v.list.map((o) => o.seen_at).sort().at(-1)!;
  if (price == null) return { price: Math.round(middle(v.list.map((o) => o.price))!), few: v.list.length, known: v.found.known, place: null, orders: v.own?.orders ?? null, factor: null, seen };
  return { price, few: null, known: v.found.known, place: v.found.place, orders: v.own?.orders ?? null, factor: v.found.factors.find((f) => f.id === v.found.first) ?? null, seen };
}

/** Raqobatchilar sahifasi uchun: o'xshash tovarlar buyurtma soni bilan va ularni sotayotgan do'konlar. */
export interface KinGood { key: string; title: string; shop: string; url: string; orders: number; week: number | null; price: number; /** Siz undan necha foiz qimmatsiz. */ gap: number; yours: { id: number; title: string; price: number; orders: number | null } }
export interface KinShop { key: string; name: string; orders: number; week: number; /** Sizning nechta tovaringizga o'xshashini sotadi. */ goods: number; gap: number }
export interface KinBoard { goods: KinGood[]; shops: KinShop[]; seen: string | null }
export function kinBoard(products: Product[], kin: KinReader, most = 100): KinBoard {
  const mine = [...Map.groupBy(products.filter((p) => p.active === 1 && p.marketplace === "uzum"), (p) => p.external_product).values()].map((l) => l.reduce((a, b) => (b.price < a.price ? b : a)));
  const pairs = mine.flatMap((p) => { const v = kin(p); return v ? v.list.filter((o) => o.orders).map((o) => ({ p, o, own: v.own })) : []; });
  // Bitta tovar bir nechta tovaringizga o'xshashi mumkin: ro'yxatda bir marta, eng yaqini yonida turadi.
  const goods = [...Map.groupBy(pairs, (x) => x.o.url!)].map(([key, l]): KinGood => {
    const { p, o, own } = l.reduce((a, b) => (b.o.score > a.o.score ? b : a));
    const price = own?.price ?? p.price;
    return { key, title: o.title, shop: o.shop.replace(/, Uzum$/, ""), url: key, orders: o.orders!, week: o.week, price: o.price, gap: gapOf(price, o.price), yours: { id: p.id, title: p.title, price, orders: own?.orders ?? null } };
  }).sort((a, b) => b.orders - a.orders || (b.week ?? 0) - (a.week ?? 0) || a.price - b.price);
  // Bitta tovarning o'xshashlari ro'yxat boshini egallab olmasin: har biridan avval uchtasi turadi.
  const turn = new Map<number, number>();
  const late = new Set(goods.filter((g) => { const n = (turn.get(g.yours.id) ?? 0) + 1; turn.set(g.yours.id, n); return n > 3; }));
  goods.sort((a, b) => Number(late.has(a)) - Number(late.has(b)));
  const shops = [...Map.groupBy(pairs.filter((x) => x.o.key), (x) => x.o.key!)].map(([key, l]): KinShop => {
    const once = [...new Map(l.map((x) => [x.o.url, x.o])).values()];
    return { key, name: l[0]!.o.shop.replace(/, Uzum$/, ""), orders: once.reduce((s, o) => s + o.orders!, 0), week: once.reduce((s, o) => s + (o.week ?? 0), 0), goods: new Set(l.map((x) => x.p.external_product)).size, gap: Math.round(middle(l.map((x) => gapOf(x.own?.price ?? x.p.price, x.o.price)))!) };
  }).sort((a, b) => b.orders - a.orders || b.goods - a.goods);
  return { goods: goods.slice(0, most), shops: shops.slice(0, most), seen: pairs.map((x) => x.o.seen_at).sort().at(-1) ?? null };
}

/** Hamma tovar bo'yicha bitta xulosa: qaysi omilda nechta tovar orqada, teng yoki oldinda. */
export interface KinStanding {
  /** Solishtirilgan tovarlar va ulardan o'zi ham ko'p sotilganlar qatoridagilari. */
  goods: number;
  leads: number;
  peers: number;
  /** Shu hafta o'xshashlarni olgan xaridorlar. */
  week: number;
  factors: { id: FactorId; behind: number; even: number; ahead: number; /** Ko'p sotilganlari shu omilda qolganlaridan ustun chiqqan guruhlar. */ proven: number; groups: number }[];
}
export function kinStanding(products: Product[], kin: KinReader): KinStanding | null {
  const views = [...new Map(products.filter((p) => p.active === 1 && p.marketplace === "uzum").map((p) => [p.external_product, p])).values()].flatMap((p) => kin(p) ?? []);
  const list = views.map((v) => v.found).filter((f) => f.leaders > 0);
  if (list.length === 0) return null;
  const peers = [...new Map(views.flatMap((v) => v.list).map((o) => [o.url, o])).values()];
  const proof = new Map(evidence(list).map((e) => [e.id, e]));
  return {
    goods: list.length, leads: list.filter((f) => f.leads).length, peers: peers.length, week: peers.reduce((s, o) => s + (o.week ?? 0), 0),
    factors: FACTORS.filter((id) => id !== "stock").map((id) => {
      const states = list.flatMap((f) => f.factors.filter((x) => x.id === id).map((x) => x.state));
      const n = (s: Factor["state"]) => states.filter((x) => x === s).length;
      return { id, behind: n("behind"), even: n("even"), ahead: n("ahead"), proven: proof.get(id)?.proven ?? 0, groups: proof.get(id)?.groups ?? 0 };
    }).filter((f) => f.behind + f.even + f.ahead > 0),
  };
}
