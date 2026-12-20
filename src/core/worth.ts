import { ENOUGH_PEERS, ENOUGH_REVIEWS, type Signs } from "./factors";
import { PRICE_STEP, type Som } from "./money";

/**
 * Bozordagi o'rin bo'yicha narx. O'xshash tovarlar narxidan oraliq chiqadi: arzonroq choragi, o'rtasi va qimmatroq choragi.
 * Tovar oraliqning qayerida turishini xaridor ko'radigan belgilar hal qiladi: reyting, sharh, buyurtma, rasm, turlar va qoldiq.
 * Belgilari o'xshashlarinikidan kuchli bo'lsa, narx o'rtadan yuqoriroq, kuchsiz bo'lsa pastroq bo'ladi. Oraliqdan tashqariga chiqmaydi.
 */
export const TRAITS = ["rating", "reviews", "orders", "week", "photos", "kinds", "stock"] as const;
export type TraitId = (typeof TRAITS)[number];
export interface Trait {
  id: TraitId;
  own: number;
  /** O'xshashlarning o'rtasi. `stock` da yo'q: u faqat o'z qoldig'ingizdan. */
  them: number | null;
  /** Narxga qo'shgani yoki ayirgani, so'mda. Yig'indisi `price - mid` ga teng. */
  som: Som;
  /** Siznikida ko'p, lekin narxingiz bozordan arzon: ko'pligi shundan bo'lishi mumkin, shuning uchun narxni ko'tarmaydi. */
  held?: true;
}
export interface Worth {
  price: Som;
  low: Som;
  mid: Som;
  high: Som;
  /** Oraliq nechta tovar va nechta do'kondan chiqqani. */
  peers: number;
  shops: number;
  /** -1 dan 1 gacha: o'xshashlarga nisbatan kuch. */
  strength: number;
  /** Eng ko'p ta'sir qilgani oldin. Bo'sh bo'lsa, o'z sonlari noma'lum va narx o'rtaga teng. */
  traits: Trait[];
}
export interface WorthPeer extends Signs { source?: string | undefined; /** Nomi va bo'limi qanchalik yaqin, 0 dan 100 gacha. */ score: number }
export interface OwnSigns extends Partial<Omit<Signs, "price">> {
  /** Hozirgi narx. Bozordan arzon bo'lsa, ko'p sotilgani narxni ko'tarishga asos emas. */
  price?: Som;
  /** Oxirgi 30 kunlik sotuv bilan qoldiq necha kunga yetadi. */
  days?: number | null;
}

const clamp = (x: number) => Math.max(-1, Math.min(1, x));
/** Yaxlitlashda qolgan mayda farq eng katta omilga qo'shiladi: ro'yxat yig'indisi narxga aynan teng chiqadi. */
function settled(list: Trait[], sum: Som): Trait[] {
  const traits = [...list].sort((a, b) => Math.abs(b.som) - Math.abs(a.som));
  const left = sum - traits.reduce((s, t) => s + t.som, 0);
  if (traits[0] && left !== 0) traits[0] = { ...traits[0], som: traits[0].som + left };
  return traits;
}
const step = (x: number): Som => Math.round(x / PRICE_STEP) * PRICE_STEP;
/** Og'irlik bilan olingan ulush: yaqinroq va ko'proq buyurtma olgan tovarning narxi ko'proq gapiradi. */
function quantile(list: { v: number; w: number }[], q: number): number {
  const s = [...list].sort((a, b) => a.v - b.v);
  const all = s.reduce((n, x) => n + x.w, 0);
  let sum = 0;
  let before: { at: number; v: number } | null = null;
  for (const x of s) {
    const at = (sum + x.w / 2) / all;
    if (at >= q) return before === null ? x.v : before.v + ((x.v - before.v) * (q - before.at)) / (at - before.at);
    before = { at, v: x.v };
    sum += x.w;
  }
  return s.at(-1)!.v;
}
export const weight = (p: Pick<WorthPeer, "score" | "orders">) => (p.score / 100) * (1 + Math.log10(1 + (p.orders ?? 0)));

/** Sahifa to'liq o'qilgan bo'lsa, yozilmagan sharh va haftalik xaridor nol degani. */
const full = <T extends { orders?: number | null; week?: number | null; reviews?: number | null }>(s: T): T => (s.orders == null ? s : { ...s, week: s.week ?? 0, reviews: s.reviews ?? 0 });
/** Necha barobar farq qilsa, belgi to'liq kuchga kiradi. */
const times = (k: number) => (a: number, b: number) => clamp(Math.log((a + 1) / (b + 1)) / Math.log(k));
interface Rule { of: (s: OwnSigns) => number | null | undefined; pull: (own: number, them: number) => number; /** Belgining og'irligi. */ w: number }
const RULES: Record<Exclude<TraitId, "stock">, Rule> = {
  // Xaridor narxdan keyin birinchi qaraydiganlari og'irroq. Sharh va haftalik xaridor buyurtma bilan birga yuradi, shuning uchun yengilroq.
  rating: { of: (s) => ((s.reviews ?? 0) < ENOUGH_REVIEWS ? null : s.rating), pull: (a, b) => clamp((a - b) / 5), w: 2 },
  orders: { of: (s) => s.orders, pull: times(10), w: 2 },
  reviews: { of: (s) => s.reviews, pull: times(10), w: 1 },
  week: { of: (s) => s.week, pull: times(5), w: 1 },
  photos: { of: (s) => s.photos, pull: (a, b) => clamp((a - b) / 6), w: 1 },
  kinds: { of: (s) => s.kinds, pull: times(5), w: 0.5 },
};
/** Bitta-ikkita belgi bilan narx oraliqning chetiga borib qolmaydi. */
const LEAST = 4;
/** Arzon narx ko'paytirib yuboradigan belgilar va narx o'rtadan necha foiz past bo'lsa arzon hisoblanishi. */
const VOLUME: readonly TraitId[] = ["orders", "reviews", "week"];
const CHEAP = 0.95;
/** Shuncha kundan kamga yetsa, arzon sotishga shoshilmaydi. Shunchadan ko'pga yetsa, pul tovarda qotib turibdi. */
const SOON = 10, LONG = 120;

export function worth(own: OwnSigns, peers: WorthPeer[]): Worth | null {
  if (peers.length < ENOUGH_PEERS) return null;
  const prices = peers.map((p) => ({ v: p.price, w: weight(p) }));
  const [low, mid, high] = [quantile(prices, 0.25), quantile(prices, 0.5), quantile(prices, 0.75)];
  const me = full(own), all = peers.map(full);
  const pulls: { id: TraitId; own: number; them: number | null; x: number; w: number; held?: true }[] = [];
  const cheap = own.price !== undefined && own.price < mid * CHEAP;
  for (const id of ["rating", "orders", "reviews", "week", "photos", "kinds"] as const) {
    const { of, pull, w } = RULES[id];
    const mine = of(me);
    // Boshqa do'konlarning sahifasida turlari sanalmaydi: ular faqat buyurtmasi ma'lum sahifalar bilan solishtiriladi.
    const known = all.filter((p) => id !== "kinds" || p.orders !== null).flatMap((p) => { const v = of(p); return v == null ? [] : [{ v, w: p.score }]; });
    if (mine == null || known.length < ENOUGH_PEERS) continue;
    const them = quantile(known, 0.5);
    const x = pull(mine, them), held = cheap && x > 0 && VOLUME.includes(id);
    pulls.push({ id, own: mine, them: Math.round(them), x: held ? 0 : x, w, ...(held && { held }) });
  }
  if (own.days != null) pulls.push({ id: "stock", own: own.days, them: null, x: own.days <= SOON ? 1 - own.days / (2 * SOON) : own.days >= LONG ? -clamp(own.days / (2 * LONG)) : 0, w: 1 });
  const total = Math.max(LEAST, pulls.reduce((s, p) => s + p.w, 0));
  const strength = clamp(pulls.reduce((s, p) => s + p.x * p.w, 0) / total);
  const room = strength >= 0 ? high - mid : mid - low;
  const price = step(mid + strength * room);
  return {
    price, low: step(low), mid: step(mid), high: step(high), peers: peers.length, shops: new Set(peers.map((p) => p.source ?? "")).size, strength,
    traits: settled(pulls.map((p) => ({ id: p.id, own: p.own, them: p.them, som: step((p.x * p.w * room) / total), ...(p.held && { held: p.held }) })), price - step(mid)),
  };
}
/** Bitta tovarning kattaroq turi oraliqda ham o'sha nisbatda qimmat turadi. */
export function scaled(w: Worth, k: number): Worth {
  if (Math.abs(k - 1) < 0.01) return w;
  const [price, low, mid, high] = [w.price, w.low, w.mid, w.high].map((x) => step(x * k)) as [Som, Som, Som, Som];
  return { ...w, price, low, mid, high, traits: settled(w.traits.map((t) => ({ ...t, som: step(t.som * k) })), price - mid) };
}
