import { effort, FAR } from "./effort";
import { isFarPrice } from "./match";
import { breakdown, floorPrice, type CostInputs } from "./calc";
import { BP, ceilToStep, floorToStep, Frac, type Bp, type Som } from "./money";
import { suggest } from "./scenarios";

/** cheaper: raqobatchidan biroz arzon. same: u bilan teng. keep: faqat o'z foydasi. */
export const RULES = ["cheaper", "same", "keep"] as const;
export type Rule = (typeof RULES)[number];

/** Raqobatchidan shuncha past. */
export const CUT: Bp = 100;
/** Bir kunda narx bundan ko'p o'zgarmasin. */
export const DAY_LIMIT: Bp = 1_500;
/** Bitta tovar narxi bir kunda bundan ko'p marta o'zgarmasin. */
export const DAY_MOVES = 4;
/** Raqobatchi narxi birdan shuncha tushsa yoki ko'tarilsa, bu xato yoki aldov bo'lishi mumkin. */
export const SHARP: Bp = 4_000;
export const SHARP_HOURS = 24;
/** Bundan eski narxga qarab tavsiya berilmaydi. */
export const FRESH_HOURS = 72;

export interface RivalPrice {
  price: Som;
  /** Oxirgi o'zgarishdan oldingi narx va o'zgarish ko'rilgan payt. */
  prev: Som | null;
  changed_at: string | null;
  seen_at: string;
  in_stock: boolean;
}
export interface Situation {
  inputs: CostInputs | null;
  price: Som;
  /** Bugungi birinchi o'zgarishgacha bo'lgan narx. */
  dayStart: Som;
  movesToday: number;
  rule: Rule;
  margin: Bp;
  rivals: RivalPrice[];
  now: number;
}
export type Advice =
  /** Tannarx yoki komissiya yo'q. */
  | { kind: "no_data" }
  /** Hech qaysi narxda foyda qolmaydi. */
  | { kind: "no_price" }
  /** Yangi raqobatchi narxi yo'q. `stale`: bor, lekin eskirgan. */
  | { kind: "no_rival"; stale: boolean }
  /** Narx birdan o'zgargan. `prev` null: siznikidan bir necha barobar qimmat, boshqa tovar yoki ortiqcha nol bo'lishi mumkin. */
  | { kind: "ask"; rival: Som; prev: Som | null }
  /** Raqobatchiga yetib olsa bo'ladi, lekin foyda bir necha barobar kamayadi: tushirmagan ma'qul. `times10`: o'sha foyda uchun necha barobar ko'p sotish kerak. */
  | { kind: "far"; price: Som; profit: Som; now: Som; rival: Som; times10: number }
  | { kind: "wait"; price: Som }
  | { kind: "stay"; rival: Som | null }
  /** Raqobatchi sizning eng past narxingizdan ham arzon: ergashish zarar. */
  | { kind: "below_floor"; price: Som; rival: Som }
  | { kind: "move"; price: Som; profit: Som; rival: Som | null; limited: boolean; /** Raqobatchi narxi shubhali, lekin hozirgi narx zarar: undan chiqish kutib turmaydi. */ doubt?: true };

const HOUR = 3_600_000;
export const isFresh = (r: Pick<RivalPrice, "seen_at">, now: number) => now - Date.parse(r.seen_at) <= FRESH_HOURS * HOUR;
export const isSharp = (r: RivalPrice, now: number) =>
  r.prev !== null && r.changed_at !== null && now - Date.parse(r.changed_at) < SHARP_HOURS * HOUR && (r.price * BP <= r.prev * (BP - SHARP) || r.price * BP >= r.prev * (BP + SHARP));

/** Tavsiyaga asos bo'ladigan raqobatchi: yangi ko'rilgan, sotuvda turgan, eng arzoni. */
export const cheapest = <R extends RivalPrice>(rivals: R[], now: number): R | null =>
  rivals.filter((r) => r.in_stock && isFresh(r, now)).reduce<R | null>((m, r) => (m === null || r.price < m.price ? r : m), null);

/**
 * Narx tavsiyasi. Faqat maslahat: narxni egasi Uzum kabinetida o'zi qo'yadi.
 * Har qanday yo'lda ham natija eng past narxdan pastga tushmaydi.
 */
export function advise(s: Situation): Advice {
  if (!s.inputs) return { kind: "no_data" };
  const floor = floorPrice(s.inputs);
  if (!floor.ok) return { kind: "no_price" };

  let rival: RivalPrice | null = null;
  let target: Som;
  if (s.rule === "keep") {
    target = suggest(s.inputs, s.margin)?.price ?? floor.price;
  } else {
    rival = cheapest(s.rivals, s.now);
    if (!rival) return { kind: "no_rival", stale: s.rivals.some((r) => !isFresh(r, s.now)) };
    const sharp = isSharp(rival, s.now);
    if (sharp || (rival.price > s.price && isFarPrice(s.price, rival.price))) {
      // Narxi shubhali arzon raqobatchiga ergashilmaydi, lekin zarardan chiqish narxi baribir kerak.
      if (s.price < floor.price && rival.price < floor.price) return { kind: "below_floor", price: floor.price, rival: rival.price };
      if (s.price < floor.price) return { kind: "move", price: floor.price, profit: breakdown(s.inputs, floor.price).profit, rival: rival.price, limited: false, doubt: true };
      return { kind: "ask", rival: rival.price, prev: sharp ? rival.prev : null };
    }
    const cut = s.rule === "cheaper" ? CUT : 0;
    target = floorToStep(Frac.of(rival.price).mul(Frac.of(BP - cut, BP)));
    if (target < floor.price) return { kind: "below_floor", price: floor.price, rival: rival.price };
    const [own, then] = [breakdown(s.inputs, s.price).profit, breakdown(s.inputs, target).profit];
    const times = target < s.price ? effort({ profit: own, gain: then }) : null;
    // Kunlik chegara bilan bo'lib tushirish ham shu narxga olib boradi, shuning uchun oxirgi narxga qaraladi.
    if (times !== null && times >= FAR && s.price >= rival.price) return { kind: "far", price: target, profit: then, now: own, rival: rival.price, times10: Math.round(times * 10) };
  }

  const low = ceilToStep(Frac.of(s.dayStart).mul(Frac.of(BP - DAY_LIMIT, BP)));
  const high = floorToStep(Frac.of(s.dayStart).mul(Frac.of(BP + DAY_LIMIT, BP)));
  // Zararli narxdan chiqish kunlik chegaradan muhimroq, shuning uchun eng past narx oxirida qo'llanadi.
  const price = Math.max(floor.price, Math.min(Math.max(target, low), high));
  // Raqobatchidan allaqachon arzon bo'lsa, yana bir oz tushirish faqat foydani kamaytiradi.
  const ahead = rival !== null && price < s.price && (s.rule === "same" ? s.price <= rival.price : s.price < rival.price);
  if (price === s.price || ahead) return { kind: "stay", rival: rival?.price ?? null };
  if (s.movesToday >= DAY_MOVES && s.price >= floor.price) return { kind: "wait", price };
  return { kind: "move", price, profit: breakdown(s.inputs, price).profit, rival: rival?.price ?? null, limited: price !== target };
}

/** Tavsiya qilingan narx bo'lsa, o'sha. */
export const advisedPrice = (a: Advice): Som | null => (a.kind === "move" || a.kind === "below_floor" ? a.price : null);
