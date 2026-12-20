import { commonTitle } from "@/collect/peers";
import { modelled, unlike } from "@/collect/seek";
import { SHOPS } from "@/collect/shops";
import { marketDb, offersAt, offersFor, peersFor, seekOf, type MarketDb, type OfferRow } from "@/collect/store";
import { comparable, ENOUGH_PEERS, evidence, findings, FACTORS, middle, type Factor, type FactorId, type Findings, type Signs } from "@/core/factors";
import { isFarPrice } from "@/core/match";
import { gapOf } from "@/core/portfolio";
import { ALIKE, likeness, SAME } from "@/core/same";
import { counted, scaled, worth, type Worth } from "@/core/worth";
import type { Product } from "@/db/repo";
import { enabled, shopName } from "@/sources/registry";
import { groupOf, numbered, pageNumber, searchTitle } from "./good";
import { readyFor } from "./ready";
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
  /** O'xshashlari tovarning Uzumdagi sahifasidan topilganmi yoki faqat nomidan. */
  by?: "page" | "name";
  /** Modeli aniq tovar: narxga faqat aynan shu modelining taklifi o'lchov. */
  strict?: boolean;
  /** Qidirilgan, lekin o'xshashi chiqmagan do'konlar. */
  empty?: string[];
  /** Nomi nechta do'kondan qidirilgan. Turi nomidan tushunilmagan bo'lsa null: qidirib bo'lmaydi. */
  progress?: { looked: number; shops: number } | null;
}
/** O'xshashlar uch kunda bir o'qiladi. Bundan eskisi solishtirishga kirmaydi. */
const FRESH = 7 * 86_400_000;
const openShops = () => SHOPS.filter((s) => enabled(s.id)).length;

/** Ekranga chiqadigani: ko'p buyurtmali market ro'yxatni to'ldirib qo'ymasin, har do'kondan ham joy bo'lsin. */
const ENOUGH_READY = 8, MOST = 16, MOST_SHOPS = 14, EACH_SHOP = 4;

/** Bitta sahifa, hamma turi bilan. Narxi sotuvda turgan eng arzon turiniki. */
function signs(offers: OfferRow[]): Signs {
  const o = offers[0]!;
  // Uzum birinchi buyurtmagacha sonni ham, sharhni ham yozmaydi. Sahifa to'liq o'qilgan bo'lsa (rasmi sanalgan), bu nol degani.
  const orders = o.orders ?? (o.source === "uzum" && o.photos !== null && o.reviews === null ? 0 : null);
  return { price: o.price, orders, week: o.week, reviews: o.reviews, rating: o.rating, photos: o.photos, kinds: offers.length, out: offers.filter((x) => !x.inStock).length };
}
/**
 * Modeli aniq tovarda (telefon, quloqchin) boshqa model raqobatchi ham, narxga o'lchov ham emas: faqat shu modeli qoladi.
 * Narxi uch baravardan ko'p farq qilgani nusxa yoki xato sahifa: u ham chiqmaydi. Nomida modeli yozilmagan bo'lsa, solishtiradigan narsa yo'q.
 */
const fitting = (title: string, price: number, list: KinOffer[]): KinOffer[] => !modelled(title) ? list : !numbered(title) ? [] : list.flatMap((o) => { const near = likeness(title, o.title); return near >= SAME && !isFarPrice(price, o.price) ? [{ ...o, score: near, same: true }] : []; });
/** Bazadagi sahifalar ekrandagi ko'rinishda. Sotuvda yo'g'i va eskirgani tushib qoladi. */
const shaped = (kinds: OfferRow[], near: number, price: number, same = false): KinOffer[] => {
  const o = kinds[0];
  if (!o?.inStock) return [];
  const uzum = o.source === "uzum";
  return [{ ...signs(kinds), id: o.id, shop: uzum ? (o.seller ? inMarket(o.seller) : "Uzum Market") : shopName(o.source), source: o.source, key: uzum ? (o.seller ?? "").toLowerCase() : shopName(o.source).toLowerCase(), title: commonTitle(kinds.map((x) => x.title)), image: imageIn(kinds), url: uzum ? o.url.split("?")[0]! : o.url, inStock: true, seen_at: o.seen_at, score: near, same, odd: isFarPrice(price, o.price), watched: false }];
};
const imageIn = (kinds: OfferRow[]) => kinds.find((x) => x.image)?.image ?? null;
const byOrders = (a: KinOffer, b: KinOffer) => (b.orders ?? -1) - (a.orders ?? -1) || b.score - a.score || a.price - b.price;
/** Bitta do'konning bir xil narxdagi sahifalari ko'pincha bitta tovarning ranglari, bir xil nomdagilari esa o'lchamlari: bittasi qoladi, o'rtani og'dirmaydi. */
const once = (list: KinOffer[]) => (["price", "title"] as const).reduce((left, by) => [...Map.groupBy(left, (o) => `${o.source} ${o.key} ${o[by]}`).values()].map((l) => l.sort((a, b) => Number(b.same) - Number(a.same) || byOrders(a, b))[0]!), list);
/** Uzumdagilari buyurtmasi bo'yicha, boshqa do'konlardagisi yaqinligi bo'yicha. */
function picked(list: KinOffer[]): KinOffer[] {
  const [uzum, rest] = [list.filter((o) => o.source === "uzum"), list.filter((o) => o.source !== "uzum").sort((a, b) => Number(b.same) - Number(a.same) || b.score - a.score || a.price - b.price)];
  const turn = new Map<string, number>();
  const shops = rest.filter((o) => { const n = (turn.get(o.source!) ?? 0) + 1; turn.set(o.source!, n); return n <= EACH_SHOP; }).slice(0, MOST_SHOPS);
  return [...uzum.sort((a, b) => Number(b.same) - Number(a.same) || byOrders(a, b)).slice(0, shops.length === 0 ? MOST + MOST_SHOPS : MOST), ...shops].sort(byOrders);
}

/** Namunada qisqaroq: ko'p buyurtmali marketdan o'ntasi, boshqa do'konlardan sakkiztasi. */
const shown = (list: KinOffer[]) => { const all = picked(once(list)), market = (o: KinOffer) => o.source === "uzum"; return [...all.filter(market).slice(0, 10), ...all.filter((o) => !market(o)).slice(0, 8)].sort(byOrders); };
/** Namuna do'kon uchun: tovarning Uzumdagi sahifasi va o'xshashlari haqiqiy, o'z sonlari esa namunada yoziladi. */
export type DemoKin = Record<number, { image: string | null; category: string | null; list: KinOffer[] }>;
export function demoKinOf(goods: [id: number, title: string][], now = new Date(), market: () => MarketDb = marketDb): DemoKin {
  if (!enabled("uzum")) return {};
  try {
    const db = market();
    return Object.fromEntries(goods.flatMap(([id, title]) => {
      const fresh = (o: OfferRow) => now.getTime() - Date.parse(o.seen_at) <= FRESH;
      const page = offersAt(db, id).filter(fresh);
      if (page.length === 0) return [];
      const price = page[0]!.price;
      const near = [...peersFor(db, id).list.filter((x) => x.offers[0] && !unlike(title, x.offers[0], false)), ...readyFor(db, title, now)].filter((x) => x.offers[0]!.product !== id);
      const kin = new Map(near.flatMap((x) => shaped(x.offers.filter(fresh), x.near, price).map((o) => [o.url!, o] as const)));
      // Aynan shu tovarni sotayotgan odam ham raqobatchi: u ham ro'yxatda turadi.
      return [[id, { image: imageIn(page), category: page[0]!.category, list: shown(fitting(title, price, [...shaped(page, 100, price, true), ...kin.values()])) }]];
    }));
  } catch (e) {
    log("job_failed", { job: "offers", kind: errorKind(e) });
    return {};
  }
}
const demo = ((globalThis as typeof globalThis & { __narxlaNamunaJavob?: { at: number; value: DemoKin | null; making: Promise<void> | null } }).__narxlaNamunaJavob ??= { at: 0, value: null, making: null });
const HOLD = 10 * 60_000;
/** Namunaning hisobi orqa fonda, bittadan tovar bilan yangilanadi: boshqa so'rovlar uni kutib turmaydi. */
export function warmDemo(goods: [id: number, title: string][], now = Date.now()): Promise<void> {
  if (demo.value && now - demo.at < HOLD) return Promise.resolve();
  return (demo.making ??= (async () => {
    const value: DemoKin = {};
    for (const g of goods) {
      Object.assign(value, demoKinOf([g]));
      await new Promise((r) => setImmediate(r));
    }
    Object.assign(demo, { at: now, value });
  })().finally(() => { demo.making = null; }));
}
export async function demoKinHeld(goods: [id: number, title: string][]): Promise<DemoKin> {
  // Eskisi bor bo'lsa, darrov shu beriladi: yangisi fonda tayyorlanadi.
  const ready = warmDemo(goods);
  if (!demo.value) await ready;
  return demo.value ?? {};
}
/** O'z sonlari va tayyor ro'yxatdan solishtiruv. */
export function kinFrom(own: Signs & { image: string | null; url: string; seen_at: string; category: string | null }, all: KinOffer[], title: string): KinView {
  const list = comparable(own, fitting(title, own.price, all)).map((o) => ({ ...o, odd: isFarPrice(own.price, o.price) })).sort(byOrders);
  return { own, looked: true, list, strict: modelled(title), found: findings(own, list) };
}

/** Tayyor ko'rinishlar ikki daqiqa turadi: sahifadan sahifaga o'tgan odam bir xil hisobni qayta kutmaydi. Bozor bazasiga shu jarayon yozsa, darrov eskiradi. */
interface Kept { at: number; changes: number; view: KinView }
const keptIn = new WeakMap<MarketDb, Map<string, Kept>>();
const KEPT = 2 * 60_000, KEPT_MOST = 5_000;
const changesOf = (db: MarketDb) => db.prepare("SELECT total_changes()").pluck().get() as number;
type Asked = Pick<Product, "marketplace" | "external_product" | "title" | "price"> & Partial<Pick<Product, "shop_id" | "variant" | "sold_all" | "rating" | "by_hand" | "page">>;
/**
 * Bir odamning hamma tovari uchun: o'z sahifalari va do'konlari bitta marta o'qiladi.
 * Uzumda sahifasi bor tovarning o'xshashlari sahifasidan ham, nomidan ham topiladi. Sahifasi yo'q tovarniki faqat nomidan.
 */
export function kinReader(products: Pick<Product, "marketplace" | "external_product" | "by_hand" | "page">[], now = new Date(), market: () => MarketDb = marketDb) {
  const seen = new Map<string, KinView | null>();
  let sellers: Set<string> | null = null, side = "", changes: number | null = null;
  return (p: Asked): KinView | null => {
    const key = `${p.shop_id ?? 0}:${p.external_product}`;
    if (seen.has(key)) return seen.get(key)!;
    try {
      const db = market();
      const uzum = enabled("uzum");
      const id = uzum ? pageNumber(p) : null;
      const fresh = (o: OfferRow) => enabled(o.source) && now.getTime() - Date.parse(o.seen_at) <= FRESH;
      // Bitta odamning boshqa do'konidagi tovari unga raqobatchi emas.
      sellers ??= new Set([...new Set(products.flatMap((x) => (uzum ? (pageNumber(x) ?? []) : [])))].flatMap((x) => offersAt(db, x).slice(0, 1).flatMap((o) => (o.seller ? [o.seller.toLowerCase()] : []))));
      if (changes === null) { changes = changesOf(db); side = [...sellers].sort().join(","); }
      const kept = keptIn.get(db) ?? new Map<string, Kept>();
      if (kept.size === 0 || kept.size >= KEPT_MOST) { kept.clear(); keptIn.set(db, kept); }
      const mark = JSON.stringify([id, p.title, p.price, p.rating ?? null, side]), old = kept.get(mark);
      if (old && old.changes === changes && Math.abs(now.getTime() - old.at) < KEPT) { seen.set(key, old.view); return old.view; }
      const page = id === null ? [] : offersAt(db, id).filter(fresh);
      const peers = id === null ? null : peersFor(db, id), named = seekOf(db, p.title.trim());
      const own: Signs = page.length > 0 ? signs(page) : { price: p.price, orders: null, week: null, reviews: null, rating: p.rating ?? null, photos: null, kinds: 1, out: 0 };
      const title = p.title.trim();
      const pages = [
        ...(peers?.list ?? []).filter((x) => x.offers[0] && !unlike(title, x.offers[0], false)).map((x) => ({ near: x.near, offers: x.offers, same: false })),
        ...(named?.list ?? []).filter((x) => x.offers[0] && !unlike(title, x.offers[0], true)).map((x) => ({ near: x.near, offers: x.offers, same: false })),
        // Aynan shu nomli tovar topilgan bo'lsa, u eng yaqin o'xshash.
        ...[...Map.groupBy(offersFor(db, searchTitle({ title, variant: null })), (o) => o.url.split("?skuId=")[0]!).values()].flatMap((l) => { const near = likeness(title, l[0]!.title); return near >= ALIKE ? [{ near, offers: l as OfferRow[], same: near >= SAME }] : []; }),
      ];
      // O'zining navbati hali kelmagan bo'lsa ham, boshqalar uchun yig'ilganidan mosi darrov ko'rinadi.
      if (pages.length < ENOUGH_READY) pages.push(...readyFor(db, title, now).map((x) => ({ near: x.near, offers: x.offers, same: false })));
      const kin = new Map<string, KinOffer>();
      for (const { near, offers, same } of pages) {
        const kinds = offers.filter(fresh), first = kinds[0];
        if (!first || (first.source === "uzum" && first.product === id && id !== null) || (first.source === "uzum" && first.seller && sellers.has(first.seller.toLowerCase()))) continue;
        for (const o of shaped(kinds, near, own.price, same)) { const old = kin.get(o.url!); if (!old || old.score < o.score) kin.set(o.url!, old && old.kinds > o.kinds ? { ...old, score: o.score, same: o.same } : o); }
      }
      const strict = modelled(title);
      const close = picked(once(comparable(own, fitting(title, own.price, [...kin.values()]))));
      const view: KinView = {
        own: page.length > 0 ? { ...own, image: imageIn(page), url: page[0]!.url.split("?")[0]!, seen_at: page[0]!.seen_at, category: page[0]!.category } : null,
        looked: peers?.looked != null || (named?.looked ?? 0) > 0, list: close, strict, found: findings(own, close),
        empty: (named?.sources ?? []).filter((s) => !close.some((o) => o.source === s)),
        by: id === null ? "name" : "page", progress: named && { looked: Math.min(named.looked, openShops()), shops: openShops() },
      };
      seen.set(key, view);
      // Hali qidirilayotgan tovar saqlanmaydi: yangi topilgani darrov ko'rinsin.
      if (!view.progress || view.progress.looked >= view.progress.shops || close.length >= ENOUGH_READY) kept.set(mark, { at: now.getTime(), changes: changes!, view });
      return view;
    } catch (e) {
      log("job_failed", { job: "offers", kind: errorKind(e) });
      return null;
    }
  };
}
/** Tovarning bozordagi narxi: o'xshashlarining o'rtasi va reytingi qo'shgani. Kattaroq turi o'z nisbatida hisoblanadi. */
export function worthReader(products: Product[], kin: KinReader) {
  const groups = Map.groupBy(products.filter((p) => p.active === 1), groupOf);
  const seen = new Map<string, Worth | null>();
  return (p: Product): Worth | null => {
    if (p.price <= 0) return null;
    const key = groupOf(p), all = groups.get(key) ?? [p];
    const cheapest = Math.min(...all.map((x) => x.price), p.price);
    if (!seen.has(key)) {
      const v = kin(p);
      const sum = (of: (x: Product) => number | null) => (all.some((x) => of(x) !== null) ? all.reduce((n, x) => n + (of(x) ?? 0), 0) : null);
      const [sold, stock] = [sum((x) => x.sold30), sum((x) => x.stock)];
      // Kam sotiladigan tovarda kunlar soni tasodifga bog'liq: besh donadan kam sotilgan bo'lsa olinmaydi.
      const days = sold !== null && stock !== null && sold >= 5 && stock > 0 ? Math.round((stock * 30) / sold) : null;
      seen.set(key, v ? worth({ rating: v.own?.rating ?? null, reviews: v.own?.reviews ?? null, days }, counted(v).map((o) => ({ ...o, source: o.source }))) : null);
    }
    const w = seen.get(key)!;
    return w && scaled(w, p.price / cheapest);
  };
}
export type KinReader = (p: Product) => KinView | null;

/** Ro'yxat va bosh sahifa uchun qisqasi. `few`: o'xshashi kam, o'rtadagi narxi ko'rsatiladi, lekin xulosa chiqarilmaydi. */
export interface KinBrief { /** Eng ko'p sotilgan o'xshashi. */ top: { image: string | null; orders: number | null }; /** O'xshashlarining o'rtasi: tavsiya ham shundan boshlanadi. */ price: number; /** Qaysi do'konlardan, ko'pi oldin. */ from: string[]; few: number | null; known: number; place: number | null; orders: number | null; factor: Factor | null; seen: string }
export function kinBrief(v: KinView | null): KinBrief | null {
  const list = v ? counted(v) : [];
  if (!v || list.length === 0) return null;
  const price = Math.round(middle(list.map((o) => o.price))!);
  const from = [...Map.groupBy(list, (o) => o.source ?? "uzum")].sort((a, b) => b[1].length - a[1].length).map(([s]) => shopName(s));
  const seen = v.list.map((o) => o.seen_at).sort().at(-1)!;
  const top = { image: v.list[0]!.image, orders: v.list[0]!.orders };
  if (list.length < ENOUGH_PEERS) return { top, price, from, few: list.length, known: v.found.known, place: null, orders: v.own?.orders ?? null, factor: null, seen };
  return { top, price, from, few: null, known: v.found.known, place: v.found.place, orders: v.own?.orders ?? null, factor: v.found.factors.find((f) => f.id === v.found.first) ?? null, seen };
}

/** Raqobatchilar sahifasi uchun: o'xshash tovarlar buyurtma soni bilan va ularni sotayotgan do'konlar. */
export interface KinGood { key: string; image: string | null; title: string; shop: string; url: string; orders: number; week: number | null; price: number; /** Siz undan necha foiz qimmatsiz. */ gap: number; yours: { id: number; image: string | null; title: string; price: number; orders: number | null } }
export interface KinShop { key: string; name: string; orders: number; week: number; /** Sizning nechta tovaringizga o'xshashini sotadi. */ goods: number; gap: number }
export interface KinBoard { goods: KinGood[]; shops: KinShop[]; seen: string | null }
export function kinBoard(products: Product[], kin: KinReader, most = 100): KinBoard {
  const mine = [...Map.groupBy(products.filter((p) => p.active === 1), groupOf).values()].map((l) => l.reduce((a, b) => (b.price < a.price ? b : a)));
  const pairs = mine.flatMap((p) => { const v = kin(p); return v ? v.list.filter((o) => o.orders).map((o) => ({ p, o, own: v.own })) : []; });
  // Bitta tovar bir nechta tovaringizga o'xshashi mumkin: ro'yxatda bir marta, eng yaqini yonida turadi.
  const goods = [...Map.groupBy(pairs, (x) => x.o.url!)].map(([key, l]): KinGood => {
    const { p, o, own } = l.reduce((a, b) => (b.o.score > a.o.score ? b : a));
    const price = own?.price ?? p.price;
    return { key, image: o.image, title: o.title, shop: o.shop.replace(/, Uzum$/, ""), url: key, orders: o.orders!, week: o.week, price: o.price, gap: gapOf(price, o.price), yours: { id: p.id, image: own?.image ?? null, title: p.title, price, orders: own?.orders ?? null } };
  }).sort((a, b) => b.orders - a.orders || (b.week ?? 0) - (a.week ?? 0) || a.price - b.price);
  // Bitta tovarning o'xshashlari ro'yxat boshini egallab olmasin: har biridan avval uchtasi turadi.
  const turn = new Map<number, number>();
  const late = new Set(goods.filter((g) => { const n = (turn.get(g.yours.id) ?? 0) + 1; turn.set(g.yours.id, n); return n > 3; }));
  goods.sort((a, b) => Number(late.has(a)) - Number(late.has(b)));
  const shops = [...Map.groupBy(pairs.filter((x) => x.o.key), (x) => x.o.key!)].map(([key, l]): KinShop => {
    const once = [...new Map(l.map((x) => [x.o.url, x.o])).values()];
    return { key, name: l[0]!.o.shop.replace(/, Uzum$/, ""), orders: once.reduce((s, o) => s + o.orders!, 0), week: once.reduce((s, o) => s + (o.week ?? 0), 0), goods: new Set(l.map((x) => groupOf(x.p))).size, gap: Math.round(middle(l.map((x) => gapOf(x.own?.price ?? x.p.price, x.o.price)))!) };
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
  const views = [...new Map(products.filter((p) => p.active === 1).map((p) => [groupOf(p), p])).values()].flatMap((p) => kin(p) ?? []);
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
