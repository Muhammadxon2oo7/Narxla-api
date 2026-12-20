import { suggest, verdictOf, type Verdict } from "@/core/scenarios";
import { checkOldPrice, guessDiscountStart, type OldPriceCheck } from "@/core/oldPrice";
import { summarize, type ItemState } from "@/core/portfolio";
import { breakdown, type CostInputs, type Breakdown } from "@/core/calc";
import type { Market } from "@/core/market";
import type { Worth } from "@/core/worth";
import type { KinBrief } from "./kin";
import { advisedPrice, type Advice, type Rule } from "@/core/advice";
import type { PriceChange, PriceDay, Product, Rival, User } from "@/db/repo";
import { doubtfulCost, knownCost, resolveInputs, sizeMissing, type Resolved } from "./inputs";
import { adviceFor, rivalView, today, type RivalView, type Watched } from "./watch";

export interface PromoView {
  /** null: tovar aksiyada qatnashyapti, narxini Uzum bermagan. */
  price: number | null;
  name: string | null;
  until: string;
  joined: boolean;
  /** Aksiya narxida nima bo'ladi; tannarx noma'lum bo'lsa null. */
  result: Breakdown | null;
  state: Verdict | null;
}
export interface ItemView {
  id: number;
  /** Bitta tovarning turlari shu kalit bilan birlashadi. */
  group: string;
  market: Market;
  title: string;
  variant: string | null;
  price: number;
  stock: number | null;
  sold30: number | null;
  /** Uzumda yozilgan jami sotuv, qaytgani va reyting. */
  soldAll: number | null;
  returnedAll: number | null;
  rating: number | null;
  state: ItemState;
  result: Breakdown | null;
  floor: number | null;
  suggested: { price: number; margin: number; reduced: boolean } | null;
  origins: Resolved["origins"];
  missing: Resolved["missing"];
  approximate: boolean;
  oldPrice: OldPriceCheck["status"];
  promo: PromoView | null;
  /** Kabinetda qadoq o'lchami yozilmagan: eng yuqori yetkazish haqi ketadi. */
  noSize: boolean;
  /** Eng arzon va eng qimmat raqobatchi narxi, hozir sotayotganlari soni va kuzatuvdagilarning hammasi. */
  rival: number | null;
  high: number | null;
  live: number;
  watched: number;
  advice: Advice["kind"];
  /** Tavsiya narx va shunda bittasidan qoladigani. */
  to: number | null;
  gain: number | null;
  /** Tavsiya kuzatuvdagi raqobatchidan emas, o'xshash tovarlardan chiqqan. `mid`: ularning o'rtacha narxi. */
  mid: number | null;
}
export interface BoardView {
  items: ItemView[];
  counts: Record<ItemState, number>;
  left30: number | null;
  covered: number;
  oldPriceRisks: number;
}

const label = (h: PriceDay[]) => h.map((d) => ({ day: d.day, low: d.low }));

export function oldPriceOf(p: Product, history: PriceDay[]): OldPriceCheck {
  const days = label(history);
  return checkOldPrice(days, p.price, p.old_price, p.discount_start ?? guessDiscountStart(days, p.price));
}

function promoView(p: Product, inputs: CostInputs | null, now: Date): PromoView | null {
  if (!p.promo_until || Date.parse(p.promo_until) <= now.getTime()) return null;
  const result = inputs && p.promo_price ? breakdown(inputs, p.promo_price) : null;
  return { price: p.promo_price, name: p.promo_name, until: p.promo_until, joined: p.promo_in === 1, result, state: result && verdictOf(result) };
}

export function board(user: User, products: Product[], historyOf: (id: number) => PriceDay[], watched?: Map<number, Watched>, now = new Date()): BoardView {
  const resolved = new Map(products.map((p) => [p.id, resolveInputs(p, user)]));
  const summary = summarize(products.map((p) => ({ id: String(p.id), price: p.price, inputs: resolved.get(p.id)!.inputs, sold30: p.sold30 })));
  const byId = new Map(products.map((p) => [String(p.id), p]));
  let risks = 0;
  const items = summary.items.map((j): ItemView => {
    const p = byId.get(j.id)!;
    const r = resolved.get(p.id)!;
    const history = historyOf(p.id);
    const oldPrice = oldPriceOf(p, history).status;
    if (oldPrice === "too_high") risks++;
    const w = watched?.get(p.id);
    // Ergashib bo'lmaydigan raqobatchida chegaraning o'zi tavsiya emas. Faqat zarardagi tovarga undan chiqish narxi sifatida aytiladi.
    const suggested = r.inputs ? suggest(r.inputs, user.margin) : null;
    // Zarardan chiqish uchun narxni birdan 30 foizdan ko'p ko'tarish kerak bo'lsa, avval zararsiz narx aytiladi.
    // Raqobatchisi yo'q tovarda tavsiya faqat xohlagan foydadan chiqadi: tovar sahifasidagi son bilan bir xil.
    const alone = w?.watched === 0 && !(w.advice.kind === "move" && w.advice.by) && w.advice.kind === "move" && suggested !== null;
    const to = !w || (w.advice.kind === "below_floor" && j.state !== "loss") ? null : alone ? (j.state === "loss" && j.floor !== null && suggested.price * 10 > p.price * 13 ? j.floor : suggested.price) : advisedPrice(w.advice);
    return {
      id: p.id,
      group: `${p.shop_id}:${p.external_product}`,
      market: p.marketplace,
      title: p.title,
      variant: p.variant,
      price: p.price,
      stock: p.stock,
      sold30: p.sold30,
      soldAll: p.sold_all ?? null,
      returnedAll: p.returned_all ?? null,
      rating: p.rating ?? null,
      state: j.state,
      result: j.result,
      floor: j.floor,
      suggested,
      origins: r.origins,
      missing: r.missing,
      approximate: r.approximate,
      oldPrice,
      promo: promoView(p, r.inputs, now),
      noSize: sizeMissing(p),
      rival: w?.low ?? null,
      high: w?.high ?? null,
      live: w?.live ?? 0,
      watched: w?.watched ?? 0,
      advice: w?.advice.kind ?? "no_rival",
      to,
      gain: to !== null && r.inputs ? breakdown(r.inputs, to).profit : null,
      mid: w && (("by" in w.advice && w.advice.by) || (w.advice.kind === "fair" && w.advice.rival === null)) ? (w.worth?.mid ?? null) : null,
    };
  });
  return { items, counts: summary.counts, left30: summary.left30, covered: summary.coveredItems, oldPriceRisks: risks };
}

/** Ro'yxat qatori: brauzerga faqat ko'rinadigan narsa ketadi. */
export interface RowView {
  id: number;
  variant: string | null;
  price: number;
  stock: number | null;
  sold30: number | null;
  soldAll: number | null;
  state: ItemState;
  profit: number | null;
  approximate: boolean;
  need: "cost" | "commission" | null;
  /** Faqat sizdan arzon bo'lsa. */
  rival: number | null;
  floor: number | null;
  low: number | null;
  high: number | null;
  live: number;
  watched: number;
  advice: Advice["kind"];
  to: number | null;
  gain: number | null;
  mid: number | null;
  oldRisk: boolean;
  noSize: boolean;
  promo: { price: number | null; profit: number | null; state: Verdict | null } | null;
}
export interface GroupView {
  key: string;
  title: string;
  market: Market;
  rating: number | null;
  /** Turlarining eng yomon holati. */
  state: ItemState;
  items: RowView[];
  /** Oxirgi 30 kunlik sotuv, 5 kundan jamlangan. Kunlik sotuvi o'qilmaydigan yoki juda kam sotiladigan tovarda yo'q. */
  trend?: number[];
  /** Shu bo'limdagi o'xshash tovarlar bilan solishtiruv. Yetarli o'xshash topilmasa yo'q. */
  kin?: KinBrief;
  /** Tovarning marketdagi birinchi rasmi, manzili. */
  image?: string;
}
/** Bitta tovarning hamma turi bitta qatorda. Tartib `board` dagidek: eng muhimi tepada. */
export function grouped(view: BoardView): GroupView[] {
  return [...Map.groupBy(view.items, (i) => i.group)].map(([key, items]) => ({
    key,
    title: items[0]!.title,
    market: items[0]!.market,
    rating: items[0]!.rating,
    state: items[0]!.state,
    items: items.map((i) => ({
      id: i.id, variant: i.variant, price: i.price, stock: i.stock, sold30: i.sold30, soldAll: i.soldAll, state: i.state, profit: i.result?.profit ?? null, approximate: i.approximate,
      need: i.missing[0] ?? null, rival: i.rival !== null && i.rival < i.price ? i.rival : null,
      floor: i.floor, low: i.rival, high: i.high, live: i.live, watched: i.watched, advice: i.advice, to: i.to, gain: i.gain, mid: i.mid, oldRisk: i.oldPrice === "too_high", noSize: i.noSize,
      promo: i.promo && { price: i.promo.price, profit: i.promo.result?.profit ?? null, state: i.promo.state },
    })),
  }));
}
export const groupCounts = (groups: GroupView[]): Record<ItemState, number> => {
  // Har tovar bitta holatda sanaladi (eng yomon turi bo'yicha), shunda yig'indi hamma tovarga teng.
  const n = (s: ItemState) => groups.filter((g) => g.state === s).length;
  return { loss: n("loss"), attention: n("attention"), unknown: n("unknown"), ok: n("ok") };
};

export interface ProductView extends Omit<ItemView, "advice" | "mid"> {
  /** Narxini ham egasi yozadi. */
  byHand: boolean;
  /** Qo'lda yozilgan tovarning Uzumdagi sahifasi raqami. */
  page: number | null;
  shopId: number;
  /** Shu tovarning hamma turi, o'zi bilan. Bitta turi bo'lsa bo'sh. */
  siblings: { id: number; variant: string | null; price: number; state: ItemState; /** Yozilgan yoki Uzumdan o'qilgan tannarx. */ cost: number | null }[];
  /** Qadoq o'lchami kabinetda bor: hajmni qo'lda so'ramaymiz. */
  sized: boolean;
  /** Tannarxdan boshqa hamma raqam tayyor; null: komissiya ham noma'lum. */
  base: CostInputs | null;
  cost: number | null;
  uzumCost: number | null;
  /** Kabinetdagi son bilan har sotuv zarar chiqadi: egasi tasdiqlamaguncha hisobga kirmaydi. */
  costDoubt: boolean;
  history: PriceDay[];
  shownOldPrice: number | null;
  discountStart: string | null;
  litres: number | null;
  categoryId: number | null;
  categoryName: string | null;
  rule: Rule;
  rivals: RivalView[];
  dayStart: number;
  movesToday: number;
  /** Server vaqti: brauzer soati noto'g'ri bo'lsa ham tavsiya o'zgarmasin. */
  now: number;
  advice: Advice;
  /** O'xshash tovarlardan va omillardan chiqqan narx. */
  worth: Worth | null;
}
export interface Watch {
  /** Majburiy: unutilsa, tovar sahifasi bosh sahifadan boshqa narx aytadi. */
  worth: Worth | null;
  rivals: Rival[];
  changes: PriceChange[];
  /** Raqobatchi narxi tarixi. */
  days?: (rivalId: number) => PriceDay[];
}

export function productView(user: User, p: Product, history: PriceDay[], watch: Watch = { worth: null, rivals: [], changes: [] }, now = new Date(), variants: Product[] = []): ProductView {
  const item = board(user, [p], () => history, undefined, now).items[0]!;
  const kin = variants.length > 1 ? board(user, variants, () => [], undefined, now).items : [];
  const costOf = new Map(variants.map((v) => [v.id, knownCost(v)]));
  return {
    ...item,
    byHand: p.by_hand === 1,
    page: p.page ?? null,
    shopId: p.shop_id,
    siblings: kin.map(({ id, variant, price, state }) => ({ id, variant, price, state, cost: costOf.get(id) ?? null })).sort((a, b) => a.id - b.id),
    sized: (p.uzum_litres ?? 0) > 0,
    base: resolveInputs({ ...p, cost: p.cost ?? p.uzum_cost ?? 0 }, user).inputs,
    cost: p.cost,
    uzumCost: p.uzum_cost || null,
    costDoubt: doubtfulCost(p) !== null,
    history,
    shownOldPrice: p.old_price,
    discountStart: p.discount_start,
    litres: p.litres,
    categoryId: p.category_id,
    categoryName: p.category_name,
    rule: p.rule,
    rivals: watch.rivals.map((r) => rivalView(r, now.getTime(), watch.days?.(r.id))),
    ...today(p, watch.changes, now),
    now: now.getTime(),
    worth: watch.worth,
    advice: adviceFor(user, p, watch.rivals, watch.changes, now, watch.worth),
  };
}
