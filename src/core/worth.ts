import { ENOUGH_PEERS, ENOUGH_REVIEWS, middle, type Signs } from "./factors";
import { PRICE_STEP, type Som } from "./money";

/**
 * Bozordagi narx. O'xshash tovarlar narxining o'rtasi olinadi: har biri bitta ovoz, og'irlik yo'q, qo'lda tekshirsa bo'ladi.
 * Unga faqat o'lchangan omil qo'shiladi. Reyting baland tovar qimmatroq sotilyapti, buyurtmasi, sharhi va rasmi ko'pi esa yo'q.
 * O'lchov: `npm run omil`, sonlari va usuli docs/hisob.md da.
 */
export const RATING = {
  /** Reyting bir ballga yuqori bo'lsa, narx necha barobar farq qilishi (logarifmda) va 95 foizlik oralig'i. */
  per: 0.32, least: 0.113, most: 0.563,
  /** Nechta o'lchov va nechta guruhdan, qaysi kuni. */
  goods: 292, groups: 80, on: "2026-12-20",
} as const;
export interface Worth {
  price: Som;
  /** Arzonroq choragi, o'rtasi va qimmatroq choragi: o'xshashlarning yarmi `low` va `high` orasida turadi. */
  low: Som;
  mid: Som;
  high: Som;
  peers: number;
  /** Qaysi do'kondan nechta tovar, ko'pi oldin. */
  from: { source: string; n: number }[];
  /** Narx o'rtadan necha barobar farq qilgani. Reyting hisobga olinmagan bo'lsa 1. */
  lift: number;
  /** O'zining va o'xshashlarining reytingi (47 = 4,7) va shundan qo'shilgan yoki ayirilgan so'm. */
  rating: { own: number; them: number; som: Som } | null;
  /** Oxirgi 30 kunlik sotuv bilan qoldiq necha kunga yetadi. Narxga qo'shilmaydi. */
  days: number | null;
}
export interface WorthPeer extends Signs { source?: string | undefined }
export interface OwnSigns extends Partial<Pick<Signs, "rating" | "reviews">> { days?: number | null }

const step = (x: number): Som => Math.round(x / PRICE_STEP) * PRICE_STEP;
function quantile(list: number[], q: number): number {
  const s = [...list].sort((a, b) => a - b), at = (s.length - 1) * q, i = Math.floor(at);
  return s[i]! + ((s[i + 1] ?? s[i]!) - s[i]!) * (at - i);
}
/** Ikki-uch sharhdan chiqqan reyting hisobga olinmaydi. */
const rated = (s: Partial<Pick<Signs, "rating" | "reviews">>) => ((s.reviews ?? 0) >= ENOUGH_REVIEWS ? (s.rating ?? null) : null);

export function worth(own: OwnSigns, peers: WorthPeer[]): Worth | null {
  if (peers.length < ENOUGH_PEERS) return null;
  const prices = peers.map((p) => p.price);
  const [low, mid, high] = [0.25, 0.5, 0.75].map((q) => step(quantile(prices, q))) as [Som, Som, Som];
  const mine = rated(own), known = peers.flatMap((p) => rated(p) ?? []);
  const them = known.length < ENOUGH_PEERS ? null : Math.round(middle(known)!);
  const price = mine === null || them === null ? mid : step(Math.min(Math.max(mid * Math.exp((RATING.per * (mine - them)) / 10), low), high));
  const count = new Map<string, number>();
  for (const p of peers) count.set(p.source ?? "uzum", (count.get(p.source ?? "uzum") ?? 0) + 1);
  return {
    price, low, mid, high, peers: peers.length, lift: mid > 0 ? price / mid : 1, days: own.days ?? null,
    from: [...count].map(([source, n]) => ({ source, n })).sort((a, b) => b.n - a.n || a.source.localeCompare(b.source)),
    rating: mine === null || them === null ? null : { own: mine, them, som: price - mid },
  };
}
/** Bitta tovarning kattaroq turi oraliqda ham o'sha nisbatda qimmat turadi. */
export function scaled(w: Worth, k: number): Worth {
  if (Math.abs(k - 1) < 0.01) return w;
  const [price, low, mid, high] = [w.price, w.low, w.mid, w.high].map((x) => step(x * k)) as [Som, Som, Som, Som];
  return { ...w, price, low, mid, high, rating: w.rating && { ...w.rating, som: price - mid } };
}
/** Narxga o'lchov bo'ladiganlari. Modeli aniq tovarda faqat aynan shu modeli. */
export const counted = <T extends { same: boolean }>(v: { strict?: boolean; list: T[] }): T[] => (v.strict ? v.list.filter((o) => o.same) : v.list);
