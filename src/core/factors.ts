import type { Som } from "./money";
import { isFarPrice } from "./match";

/**
 * Sotuvga nima xalaqit beryapti: tovar shu bo'limdagi o'xshashlari bilan omilma-omil solishtiriladi.
 * O'xshashlar buyurtma soni bo'yicha ikkiga bo'linadi: ko'p sotilganlari va qolganlari. Omil ikkalasida farq qilsa, bu dalil,
 * farq qilmasa, buni ham aytamiz. Bog'liqlik sabab degani emas: shuning uchun "shunday qilsangiz sotiladi" deyilmaydi.
 */
export interface Signs {
  price: Som;
  /** Jami buyurtma, shu haftadagi xaridor, sharh, reyting (47 = 4,7), rasm va tur soni. Noma'lumi null. */
  orders: number | null;
  week: number | null;
  reviews: number | null;
  rating: number | null;
  photos: number | null;
  kinds: number;
  /** Sotuvda yo'q turlari. */
  out: number;
}
export const FACTORS = ["stock", "price", "rating", "photos", "reviews", "kinds"] as const;
export type FactorId = (typeof FACTORS)[number];
export interface Factor {
  id: FactorId;
  own: number;
  /** Ko'p sotilganlarining va qolganlarining o'rtasi. `stock` da solishtirilmaydi. */
  top: number | null;
  rest: number | null;
  state: "behind" | "even" | "ahead";
  /** Ko'p sotilganlari shu omilda qolganlaridan ustun: shu guruhda buning ahamiyati ko'rinib turibdi. */
  proven: boolean;
}
export interface Findings {
  /** Buyurtmasi ma'lum o'xshashlar soni va ulardan ko'p sotilganlari. */
  known: number;
  leaders: number;
  /** Buyurtma bo'yicha o'rni, o'zi bilan. O'z buyurtmasi noma'lum bo'lsa null. */
  place: number | null;
  /** Ko'p sotilganlaridagi o'rtacha buyurtma. */
  topOrders: number | null;
  factors: Factor[];
  /** Birinchi navbatda tuzatiladigani. Kamchilik ko'rinmasa null. */
  first: FactorId | null;
  /** O'zi ham ko'p sotilganlar qatorida. */
  leads: boolean;
}
/** Ikki-uch sharhdan chiqqan 5,0 reyting emas: shundan kam sharhlisi solishtirilmaydi. */
export const ENOUGH_REVIEWS = 5;
/** Shundan kam o'xshash bilan xulosa qilinmaydi. */
export const ENOUGH_PEERS = 4;

export function middle(list: number[]): number | null {
  if (list.length === 0) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
const known = (list: Signs[], of: (s: Signs) => number | null) => list.map(of).filter((x): x is number => x !== null);

/** Narxi uch baravardan ko'p farq qiladigani boshqa toifadagi tovar: u bilan solishtirilmaydi. */
export const comparable = <T extends Signs>(own: Pick<Signs, "price">, peers: T[]): T[] => peers.filter((p) => !isFarPrice(own.price, p.price));

interface Rule { of: (s: Signs) => number | null; /** Kam bo'lgani yaxshimi. */ less?: true; /** Shuncha farqdan kami farq emas. */ apart: (a: number, b: number) => boolean }
const times = (k: number) => (a: number, b: number) => Math.max(a, b) >= Math.max(Math.min(a, b), 1) * k;
const RULES: Record<Exclude<FactorId, "stock">, Rule> = {
  price: { of: (s) => s.price, less: true, apart: times(1.1) },
  rating: { of: (s) => (s.reviews !== null && s.reviews < ENOUGH_REVIEWS ? null : s.rating), apart: (a, b) => Math.abs(a - b) >= 2 },
  photos: { of: (s) => s.photos, apart: (a, b) => Math.abs(a - b) >= 2 && times(1.4)(a, b) },
  reviews: { of: (s) => s.reviews, apart: (a, b) => Math.abs(a - b) >= 5 && times(2)(a, b) },
  kinds: { of: (s) => s.kinds, apart: (a, b) => Math.abs(a - b) >= 2 && times(2)(a, b) },
};

export function findings(own: Signs, all: Signs[]): Findings {
  const peers = comparable(own, all).filter((p) => p.orders !== null).sort((a, b) => b.orders! - a.orders!);
  // Uchdan biri, lekin kamida ikkitasi. Chegarada buyurtmasi teng turganlari ajratilmaydi.
  const cut = peers[Math.max(2, Math.ceil(peers.length / 3)) - 1]?.orders ?? 0;
  const enough = peers.length >= ENOUGH_PEERS;
  // Bitta ham buyurtmasi yo'q tovar "ko'p sotilgan" bo'lolmaydi. Bunday ikkitasi topilmasa, xulosa ham yo'q.
  const sold = peers.filter((p) => p.orders! >= Math.max(cut, 1));
  const leaders = enough && sold.length > 1 ? sold : [];
  const rest = leaders.length > 0 ? peers.filter((p) => !leaders.includes(p)) : [];
  const factors: Factor[] = [];
  if (own.out > 0) factors.push({ id: "stock", own: own.out, top: null, rest: null, state: "behind", proven: false });
  for (const id of ["price", "rating", "photos", "reviews", "kinds"] as const) {
    const { of, less, apart } = RULES[id];
    const mine = of(own);
    const top = middle(known(leaders, of));
    if (mine === null || top === null) continue;
    const others = middle(known(rest, of));
    const better = (a: number, b: number) => (less ? a < b : a > b);
    factors.push({
      id, own: mine, top: Math.round(top), rest: others === null ? null : Math.round(others),
      state: !apart(mine, top) ? "even" : better(mine, top) ? "ahead" : "behind",
      proven: others !== null && apart(top, others) && better(top, others),
    });
  }
  const behind = factors.filter((f) => f.state === "behind");
  // Sharh buyurtmadan keyin yig'iladi: u natija, shuning uchun birinchi ish qilib aytilmaydi. Turlar soni ham shunday.
  // O'zi ko'p sotilganlar qatorida bo'lsa, farqi savdosiga xalaqit bermayapti: faqat tugagan turi aytiladi.
  const leads = leaders.length > 0 && own.orders !== null && own.orders >= cut;
  const causes = behind.filter((f) => f.id !== "reviews" && f.id !== "kinds" && (!leads || f.id === "stock"));
  const first = causes.find((f) => f.id === "stock" && own.out * 2 >= own.kinds) ?? causes.find((f) => f.proven) ?? causes.find((f) => f.id !== "stock") ?? causes[0] ?? null;
  return {
    known: peers.length, leaders: leaders.length,
    place: own.orders === null || peers.length === 0 ? null : 1 + peers.filter((p) => p.orders! > own.orders!).length,
    topOrders: leaders.length > 0 ? Math.round(middle(leaders.map((p) => p.orders!))!) : null,
    factors, first: first?.id ?? null, leads,
  };
}

export type SignId = "price" | "orders" | "week" | "rating" | "reviews" | "photos" | "kinds";
export interface Pair { id: SignId; you: number | null; them: number | null; who: "you" | "them" | null }
/** Bitta raqobatchi bilan yonma-yon. Sezilarli farq bo'lmasa, hech kim ustun emas. Ikkalasida ham yo'q son tushib qoladi. */
export function compare(own: Signs | null, other: Signs): Pair[] {
  const rule: Record<SignId, Rule> = { ...RULES, orders: { of: (s) => s.orders, apart: (a, b) => a !== b && times(1.2)(a, b) }, week: { of: (s) => s.week, apart: (a, b) => a !== b && times(1.2)(a, b) } };
  // Sahifa to'liq o'qilgan bo'lsa, yozilmagan sharh va haftalik xaridor nol degani.
  const full = (s: Signs): Signs => (s.orders === null ? s : { ...s, week: s.week ?? 0, reviews: s.reviews ?? 0 });
  const [a, b] = [own && full(own), full(other)];
  return (["price", "orders", "week", "rating", "reviews", "photos", "kinds"] as const).flatMap((id): Pair[] => {
    const { of, less, apart } = rule[id];
    const [you, them] = [a && of(a), of(b)];
    if ((you === null && them === null) || (you === 0 && them === 0)) return [];
    return [{ id, you, them, who: you === null || them === null || !apart(you, them) ? null : you < them === Boolean(less) ? "you" : "them" }];
  });
}

/** Bir nechta guruhdagi xulosa: ko'p sotilganlari qolganlaridan nimada farq qiladi. */
export function evidence(list: Findings[]): { id: FactorId; groups: number; proven: number }[] {
  return (["price", "rating", "photos", "kinds"] as const).map((id) => {
    const with_ = list.flatMap((f) => f.factors.filter((x) => x.id === id && x.rest !== null));
    return { id, groups: with_.length, proven: with_.filter((x) => x.proven).length };
  });
}
