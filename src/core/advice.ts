import { effort, FAR } from "./effort";
import { middle } from "./factors";
import { isFarPrice } from "./match";
import { breakdown, floorPrice, type CostInputs } from "./calc";
import { BP, ceilToStep, floorToStep, Frac, type Bp, type Som } from "./money";
import { suggest } from "./scenarios";
import type { TraitId, Worth } from "./worth";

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
/** O'xshashlardan chiqqan narx hozirgisidan shundan kam farq qilsa, tegishga arzimaydi. */
export const NEAR: Bp = 500;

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
  /** O'xshash tovarlar narxi va tovarning ular orasidagi o'rni. */
  market?: Worth | null;
  now: number;
}
/** `market`: kuzatuvdagi raqobatchi yo'q, narx o'xshash tovarlardan va omillardan chiqqan. Unda `rival` ularning o'rtacha narxi. */
export type By = "market";
export type Advice =
  /** Tannarx yoki komissiya yo'q. */
  | { kind: "no_data" }
  /** Tannarxi yo'q, lekin o'xshashlari bor: bozordagi narxi aytiladi, zarar chegarasi tekshirilmagan. */
  | { kind: "fair"; price: Som; /** Bozorga mos narx. Bir kunda yetib bo'lmasa, `price` bugungi qadam. */ fit: Som; limited: boolean; mid: Som; /** Kuzatuvdagi eng arzon raqobatchi, narx shundan chiqqan bo'lsa. */ rival: Som | null }
  /** Hech qaysi narxda foyda qolmaydi. */
  | { kind: "no_price" }
  /** Yangi raqobatchi narxi yo'q. `stale`: bor, lekin eskirgan. */
  | { kind: "no_rival"; stale: boolean }
  /** Narx birdan o'zgargan. `prev` null: siznikidan bir necha barobar qimmat, boshqa tovar yoki ortiqcha nol bo'lishi mumkin. */
  | { kind: "ask"; rival: Som; prev: Som | null }
  /** Raqobatchiga yetib olsa bo'ladi, lekin foyda bir necha barobar kamayadi: tushirmagan ma'qul. `times10`: o'sha foyda uchun necha barobar ko'p sotish kerak. */
  | { kind: "far"; price: Som; profit: Som; now: Som; rival: Som; times10: number; by?: By }
  | { kind: "wait"; price: Som }
  | { kind: "stay"; rival: Som | null; by?: By }
  /** Raqobatchi sizning eng past narxingizdan ham arzon: ergashish zarar. */
  | { kind: "below_floor"; price: Som; rival: Som; by?: By }
  | { kind: "move"; price: Som; profit: Som; rival: Som | null; limited: boolean; /** O'xshashlarining o'rtacha narxi. */ mid?: Som; /** Raqobatchi narxi shubhali, lekin hozirgi narx zarar: undan chiqish kutib turmaydi. */ doubt?: true; by?: By; /** Bozor narxidan yuqori: xohlagan foyda shundan pastda chiqmaydi. */ held?: true; /** Eng arzon raqobatchidan yuqori olindi. Bunga eng ko'p sabab bo'lgan belgi. */ above?: TraitId };

const HOUR = 3_600_000;
/** Bir kunda narx shu oraliqdan chiqmaydi. */
const dayRange = (start: Som): [Som, Som] => [ceilToStep(Frac.of(start).mul(Frac.of(BP - DAY_LIMIT, BP))), floorToStep(Frac.of(start).mul(Frac.of(BP + DAY_LIMIT, BP)))];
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
  const live = s.rivals.filter((r) => r.in_stock && isFresh(r, s.now));
  const market = s.rule !== "keep" && live.length === 0 ? (s.market ?? null) : null;
  const near = (to: Som) => Math.abs(to - s.price) * BP < s.price * NEAR;
  if (!s.inputs) {
    if (!s.market) return { kind: "no_data" };
    const low = cheapest(live, s.now);
    const led = low !== null && low.price < s.market.price && !isSharp(low, s.now) && !isFarPrice(s.market.price, low.price) ? low.price : null;
    const fit = led ?? s.market.price;
    if (near(fit)) return { kind: "stay", rival: led ?? s.market.mid, ...(led === null && { by: "market" as const }) };
    const step = (from: Som) => { const [least, most] = dayRange(from); return Math.min(Math.max(fit, least), most); };
    const price = step(s.dayStart);
    return price === s.price || s.movesToday >= DAY_MOVES ? { kind: "wait", price: step(s.price) } : { kind: "fair", price, fit, limited: price !== fit, mid: s.market.mid, rival: led };
  }
  const floor = floorPrice(s.inputs);
  if (!floor.ok) return { kind: "no_price" };

  let rival: RivalPrice | null = null;
  let target: Som;
  let extra: Pick<Extract<Advice, { kind: "move" }>, "by" | "mid" | "held" | "above"> = {};
  if (s.rule === "keep") {
    target = suggest(s.inputs, s.margin)?.price ?? floor.price;
  } else if (market) {
    if (floor.price > market.high) return { kind: "below_floor", price: floor.price, rival: market.mid, by: "market" };
    // Bozor narxi asos. Xohlagan foyda undan yuqorida bo'lsa, oraliqdan chiqmagan holda shu tomonga suriladi.
    const wish = Math.min(suggest(s.inputs, s.margin)?.price ?? floor.price, market.high);
    target = Math.max(floor.price, market.price, wish);
    extra = { by: "market", mid: market.mid, ...(target > market.price && { held: true as const }) };
    if (near(target) && s.price >= floor.price) return { kind: "stay", rival: market.mid, by: "market" };
    if (target < s.price) {
      const [own, then] = [breakdown(s.inputs, s.price).profit, breakdown(s.inputs, target).profit];
      const times = effort({ profit: own, gain: then });
      if (times !== null && times >= FAR) return { kind: "far", price: target, profit: then, now: own, rival: market.mid, times10: Math.round(times * 10), by: "market" };
    }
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
    // Xaridor ko'radigan belgilari kuchli tovar eng arzoniga tenglashmaydi: kuchiga qarab raqobatchilarning o'rtasigacha ko'tariladi.
    const strong = s.market?.strength ?? 0;
    const why = s.market?.traits.find((x) => x.som > 0)?.id;
    if (strong > 0 && why && live.length > 1) {
      const near = live.filter((r) => !isFarPrice(rival!.price, r.price)).map((r) => r.price);
      const up = floorToStep(Frac.of(Math.round(target + (Math.max(target, middle(near)!) - target) * strong)));
      if (up > target) { target = up; extra = { above: why }; }
    }
    const [own, then] = [breakdown(s.inputs, s.price).profit, breakdown(s.inputs, target).profit];
    const times = target < s.price ? effort({ profit: own, gain: then }) : null;
    // Kunlik chegara bilan bo'lib tushirish ham shu narxga olib boradi, shuning uchun oxirgi narxga qaraladi.
    if (times !== null && times >= FAR && s.price >= rival.price) return { kind: "far", price: target, profit: then, now: own, rival: rival.price, times10: Math.round(times * 10) };
  }

  const [low, high] = dayRange(s.dayStart);
  // Zararli narxdan chiqish kunlik chegaradan muhimroq, shuning uchun eng past narx oxirida qo'llanadi.
  const price = Math.max(floor.price, Math.min(Math.max(target, low), high));
  // Raqobatchidan allaqachon arzon bo'lsa, yana bir oz tushirish faqat foydani kamaytiradi.
  const ahead = rival !== null && price < s.price && (s.rule === "same" ? s.price <= rival.price : s.price < rival.price);
  if (price === s.price || ahead) return { kind: "stay", rival: rival?.price ?? null };
  if (s.movesToday >= DAY_MOVES && s.price >= floor.price) return { kind: "wait", price };
  return { kind: "move", price, profit: breakdown(s.inputs, price).profit, rival: rival?.price ?? null, limited: price !== target, ...extra };
}

/** Tavsiya qilingan narx bo'lsa, o'sha. */
export const advisedPrice = (a: Advice): Som | null => (a.kind === "move" || a.kind === "below_floor" || a.kind === "fair" ? a.price : null);
