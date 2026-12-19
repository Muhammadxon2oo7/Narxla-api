import { breakdown, COST_KEYS, floorPrice, type CostInputs } from "@/core/calc";
import { ASSUMED_LITRES, formAssumptions, formInputs } from "@/core/form";
import { comparePrices, discountedPrice, floorRange, maxDiscount, suggest, verdictOf } from "@/core/scenarios";
import { MAX_SOM } from "@/core/money";
import type { User } from "@/db/repo";
import { LANGS, num, pct, pctNum, times10, translator, type Translator } from "@/i18n";
import { pickedCategory } from "@/server/picked";
import { popularCategories } from "@/server/popular";
import { category, feePack } from "@/tariffs";
import { searchCategories } from "@/tariffs/search";
import { parseAmount, splitProduct } from "./amount";

/**
 * Suhbat mantig'i Telegram'dan mustaqil: kiradi holat va xabar, chiqadi yangi holat va javob.
 * Natija tugmalari toifa va tannarxni o'zida olib yuradi, shuning uchun eski xabardagi tugma ham to'g'ri ishlaydi.
 */
export type State = { ask: "what" } | { ask: "cost"; cat: number } | { ask: "price"; cat: number; cost: number };
export type Button = { text: string; data: string } | { text: string; page: string };
export interface Reply {
  /** Telegram HTML. Tashqaridan kelgan matn `esc` orqali o'tadi. */
  text: string;
  buttons?: Button[][];
}
export interface Turn {
  state: State;
  replies: Reply[];
}

export const START: State = { ask: "what" };
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const b = (s: string) => `<b>${esc(s)}</b>`;
const rows = <T,>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

type Prefs = Pick<User, "lang" | "tax_regime" | "ads" | "returns" | "payout" | "margin">;

function quote(u: Prefs, cat: number, cost: number) {
  const c = category(cat);
  const picked = popularCategories(u.lang).find((p) => p.id === cat) ?? (c && pickedCategory(c, u.lang));
  if (!picked || !Number.isSafeInteger(cost) || cost <= 0 || cost > MAX_SOM) return null;
  const fees = feePack();
  const form = { cost, commission: picked.commission, litres: null, tax: u.tax_regime, ads: u.ads, returns: u.returns, payout: u.payout, other: 0, delivery: null, selfDelivery: picked.selfDelivery } as const;
  const inputs = formInputs(form, fees);
  return { picked, inputs, range: floorRange(inputs, formAssumptions(form, fees, new Set(u.tax_regime === "yatt" ? [] : ["tax"]))) };
}

const GREETING = /^(assalomu?|salom|hello|hi|rahmat|raxmat|ok|ха|ha|yo[\u02BB'\u2018\u2019]?q|yaxshi|ассалому?|салом|раҳмат|рахмат|привет|здравствуйте|спасибо|да|нет)(?=$|[\s,.!])/iu;
const WORDS_FOR_SUM = /(^|\s)(ming|минг|тысяч[аи]?|million|миллион|yuz|юз)(\s|$)/iu;

const askWhat = (u: Prefs, t: Translator, lead = t("bot.what")): Turn => ({
  state: START,
  replies: [{ text: esc(lead), buttons: rows(popularCategories(u.lang).slice(0, 8).map((p) => ({ text: p.name, data: `c:${p.id}` })), 2) }],
});

function askCost(u: Prefs, t: Translator, cat: number): Turn {
  const q = quote(u, cat, 1);
  if (!q) return askWhat(u, t);
  return { state: { ask: "cost", cat }, replies: [{ text: `${esc(t("bot.cost", { name: q.picked.name, p: pct(q.picked.commission) }))}\n\n${b(t("bot.cost.ask"))}` }] };
}

function result(u: Prefs, t: Translator, cat: number, cost: number): Turn {
  const q = quote(u, cat, cost);
  if (!q) return askWhat(u, t);
  const floor = floorPrice(q.inputs);
  if (!floor.ok) {
    const kind = floor.reason === "price_too_high" ? "res.big" : "res.none";
    return { state: { ask: "cost", cat }, replies: [{ text: `${b(t(kind))}\n${esc(t(`${kind}.text`))}` }] };
  }
  const best = suggest(q.inputs, u.margin);
  const id = `${cat}:${cost}`;
  const text = [
    b(t("bot.atleast", { price: t.som(floor.price) })),
    esc(t("res.atleast.note")),
    "",
    best && esc(t("bot.suggest", { price: t.som(best.price), profit: t.som(breakdown(q.inputs, best.price).profit) })),
    best?.reduced && esc(t("res.suggest.reduced", { want: pct(u.margin), got: pct(best.margin) })),
    "",
    q.range && `<i>${esc(t("bot.assumed", { tax: pct(q.inputs.tax), ads: pct(u.ads), returns: u.returns / 100, litres: ASSUMED_LITRES, low: t.som(q.range.low), high: t.som(q.range.high) }))}</i>`,
    q.picked.selfDelivery && esc(t("bot.delivery")),
    "",
    esc(t("bot.try")),
  ].filter((x) => typeof x === "string").join("\n").replace(/\n{3,}/g, "\n\n");
  return {
    state: { ask: "price", cat, cost },
    replies: [{
      text,
      buttons: [
        [{ text: t("bot.more"), data: `m:${id}` }, { text: t("bot.cut"), data: `d:${id}` }],
        [{ text: t("bot.promo"), data: `a:${id}` }, { text: t("bot.new"), data: "n" }],
      ],
    }],
  };
}

function atPrice(u: Prefs, t: Translator, cat: number, cost: number, price: number): Turn {
  const q = quote(u, cat, cost);
  if (!q) return askWhat(u, t);
  const r = breakdown(q.inputs, price);
  const verdict = verdictOf(r);
  const floor = floorPrice(q.inputs);
  const lines = [b(`${t("bot.at", { price: t.som(price) })}: ${t(`promo.${verdict}`).toLowerCase()}`)];
  if (verdict === "loss") {
    lines.push(esc(t("cut.loss", { loss: t.som(-r.profit) })));
    if (floor.ok) lines.push(esc(t("bot.need", { price: t.som(floor.price) })));
  } else {
    lines.push(esc(t("bot.left", { profit: t.som(r.profit), p: pctNum(Math.trunc(r.margin / 100) * 100) })));
    if (verdict === "attention") lines.push(esc(t("bot.thin")));
  }
  return { state: { ask: "price", cat, cost }, replies: [{ text: lines.join("\n"), buttons: [[{ text: t("bot.more"), data: `m:${cat}:${cost}:${price}` }, { text: t("bot.new"), data: "n" }]] }] };
}

function parts(t: Translator, inputs: CostInputs, price: number): string {
  const r = breakdown(inputs, price);
  const rowsOf = COST_KEYS.filter((k) => r.parts[k] !== 0).map((k) => `${esc(t(`part.${k}`))}: ${num(r.parts[k])}`);
  return [b(t("more.from", { price: t.som(price) })), ...rowsOf, b(`${t(r.profit < 0 ? "part.loss" : "part.profit")}: ${t.som(r.profit)}`)].join("\n");
}

export function onText(state: State, text: string, u: Prefs): Turn {
  const t = translator(u.lang);
  const amount = parseAmount(text);
  if (state.ask === "cost") {
    if (amount?.unclear) return unclear(t, state, amount.som, (n) => `r:${state.cat}:${n}`);
    if (amount) return result(u, t, state.cat, amount.som);
  } else if (state.ask === "price" && amount) {
    if (amount.unclear) return unclear(t, state, amount.som, (n) => `s:${state.cat}:${state.cost}:${n}`);
    return atPrice(u, t, state.cat, state.cost, amount.som);
  }
  if (/^[\d\s.,]+$/.test(text.trim())) return state.ask === "what" ? askWhat(u, t) : { state, replies: [{ text: esc(t("bot.number")) }] };
  const { name, amount: cost } = splitProduct(text);
  if (GREETING.test(name)) return { state, replies: [{ text: esc(t("bot.hello")) }] };
  const found = searchCategories(name, 5).flatMap((c) => pickedCategory(c, u.lang) ?? []);
  if (found.length === 0 && (state.ask !== "what" || WORDS_FOR_SUM.test(name))) return { state, replies: [{ text: esc(t("bot.number")) }] };
  if (found.length === 0) return askWhat(u, t, t("bot.none"));
  return {
    state: START,
    replies: [{
      text: esc(t("bot.which")),
      buttons: [
        ...found.map((c) => [{ text: `${c.name} (${c.path.split(", ").at(-1)})`.slice(0, 64), data: cost ? `r:${c.id}:${cost.som}` : `c:${c.id}` }]),
        [{ text: t("bot.new"), data: "n" }],
      ],
    }],
  };
}
const unclear = (t: Translator, state: State, n: number, data: (n: number) => string): Turn => ({
  state,
  replies: [{ text: esc(t("bot.thousand")), buttons: [[{ text: t.som(n * 1_000), data: data(n * 1_000) }, { text: t.som(n), data: data(n) }]] }],
});

export function onButton(state: State, data: string, u: Prefs): Turn {
  const t = translator(u.lang);
  const [kind, ...rest] = data.split(":");
  const nums = rest.map(Number);
  if (nums.some((n) => !Number.isSafeInteger(n) || n < 0)) return { state, replies: [] };
  const [cat = 0, cost = 0, extra] = nums;
  switch (kind) {
    case "n": return askWhat(u, t);
    case "c": return askCost(u, t, cat);
    case "r": return result(u, t, cat, cost);
    case "s": return atPrice(u, t, cat, cost, Math.min(extra ?? 0, MAX_SOM));
  }
  const q = quote(u, cat, cost);
  if (!q) return askWhat(u, t);
  const floor = floorPrice(q.inputs);
  const now = suggest(q.inputs, u.margin)?.price ?? (floor.ok ? floor.price : cost);
  const next: State = { ask: "price", cat, cost };
  switch (kind) {
    case "m": return { state: next, replies: [{ text: parts(t, q.inputs, Math.min(extra || now, MAX_SOM)) }] };
    case "a": return { state: next, replies: [{ text: esc(t("bot.promo.ask")) }] };
    case "d": {
      const picks = [500, 1_000, 1_500, 2_000, 3_000];
      const buttons = [picks.map((p) => ({ text: pct(p), data: `d:${cat}:${cost}:${p}` }))];
      if (!extra || extra > 9_000) return { state: next, replies: [{ text: `${esc(`${t("cut.from")}: ${t.som(now)}`)}\n${b(t("cut.pick"))}`, buttons }] };
      const c = comparePrices(q.inputs, now, discountedPrice(now, extra));
      const most = maxDiscount(q.inputs, now);
      const lines = [
        b(`${pct(extra)}. ${t("cut.price", { price: t.som(c.after.price) })}`),
        esc(c.verdict === "loss" ? t("cut.loss", { loss: t.som(-c.after.profit) }) : t("cut.left", { now: t.som(c.after.profit), was: t.som(c.before.profit) })),
        c.salesTimes10 === null ? null : esc(c.salesTimes10 > 100 ? t("cut.times.many") : t("cut.times", { x: times10(c.salesTimes10) })),
        most === null ? null : esc(t("cut.max", { p: pct(most) })),
      ].filter((x) => x !== null);
      return { state: next, replies: [{ text: lines.join("\n"), buttons }] };
    }
  }
  return { state, replies: [] };
}

export const help = (u: Prefs): Reply => {
  const t = translator(u.lang);
  return { text: `${esc(t("bot.help"))}\n\n${esc(t("shop.readonly"))}`, buttons: [[{ text: t("bot.new"), data: "n" }]] };
};
export const start = (u: Prefs): Turn => askWhat(u, translator(u.lang), translator(u.lang)("bot.what"));
export const pickLang = (u: Prefs): Reply => ({ text: esc(translator(u.lang)("bot.lang")), buttons: [LANGS.map((l) => ({ text: l.label, data: `l:${l.code}` }))] });
export const shop = (u: Prefs): Reply => {
  const t = translator(u.lang);
  return { text: esc(t("bot.shop")), buttons: [[{ text: t("bot.shop.open"), page: "/tg" }], [{ text: t("bot.shop.link"), data: "k" }]] };
};
