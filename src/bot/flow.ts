import { breakdown, COST_KEYS, floorPrice, type CostInputs } from "@/core/calc";
import { ASSUMED_LITRES, formAssumptions, formInputs, type CalcForm } from "@/core/form";
import { MAX_SOM } from "@/core/money";
import { spread } from "@/core/match";
import { comparePrices, discountedPrice, floorRange, maxDiscount, suggest, verdictOf } from "@/core/scenarios";
import { decodeShare, encodeShare } from "@/core/share";
import type { User } from "@/db/repo";
import { LANGS, num, pct, pctNum, times10, translator, type Translator } from "@/i18n";
import { pickedCategory } from "@/server/picked";
import { popularCategories } from "@/server/popular";
import { openShare, pick } from "@/server/quote";
import { feePack } from "@/tariffs";
import { searchCategories } from "@/tariffs/search";
import { parseAmount, parsePrices, splitProduct } from "./amount";

/**
 * Suhbat mantig'i Telegram'dan mustaqil: kiradi holat va xabar, chiqadi yangi holat va javob.
 * Natija tugmalari toifa va tannarxni o'zida olib yuradi, shuning uchun eski xabardagi tugma ham to'g'ri ishlaydi.
 */
export type State =
  | { ask: "what" }
  /** Raqobatchi havolasi bor: tovar yoki narx kutilyapti. */
  | { ask: "rival"; url: string; product?: number; price?: number; /** Boshqa tovarga o'xshasa ham qo'shilsin degan. */ sure?: true; /** Tasdiq kutilyapti: 0 tovar haqida, aks holda narx. */ check?: number }
  /** Kuzatuvdagi raqobatchining yangi narxi kutilyapti. */
  | { ask: "newprice"; rival: number }
  | { ask: "cost"; cat: number }
  | { ask: "price"; cat: number; cost: number };
export type Button = { text: string; on?: boolean } & (
  | { data: string }
  /** Mini App sahifasi. */
  | { page: string }
  | { url: string }
  /** Nusxa olinadigan matn. */
  | { copy: string }
  /** Suhbat tanlanadi va shu kod bilan inline natija chiqadi. */
  | { send: string }
);
export interface Reply {
  /** Telegram HTML. Tashqaridan kelgan matn `esc` orqali o'tadi. */
  text: string;
  buttons?: Button[][];
}
export interface Turn {
  state: State;
  reply: Reply | null;
  /** Tugma bosilgan xabar o'zgarmaydi, javob yangi xabar bo'ladi: oldingi natija suhbatda qolsin. */
  fresh?: true;
}
export type Prefs = Pick<User, "lang" | "tax_regime" | "ads" | "returns" | "payout" | "margin">;

export const START: State = { ask: "what" };
export const SAMPLE = { cat: 11931, cost: 58_000 };
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const bold = (s: string) => `<b>${esc(s)}</b>`;
const lines = (...list: (string | null | undefined | false)[]) => list.filter((x) => typeof x === "string").join("\n").replace(/\n{3,}/g, "\n\n").trim();
const rows = <T,>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

const formOf = (u: Prefs, cost: number) => ({ cost, litres: null, tax: u.tax_regime, ads: u.ads, returns: u.returns, payout: u.payout, other: 0, delivery: null }) as const;

export function quote(u: Prefs, cat: number, cost: number) {
  const picked = pick(cat, u.lang);
  if (!picked || !Number.isSafeInteger(cost) || cost <= 0 || cost > MAX_SOM) return null;
  const form: CalcForm = { ...formOf(u, cost), commission: picked.commission, selfDelivery: picked.selfDelivery };
  const inputs = formInputs(form, feePack());
  return {
    picked,
    inputs,
    floor: floorPrice(inputs),
    best: suggest(inputs, u.margin),
    range: floorRange(inputs, formAssumptions(form, feePack(), new Set(u.tax_regime === "yatt" ? [] : ["tax"]))),
  };
}
export const codeOf = (u: Prefs, cat: number, cost: number, price: number) => encodeShare({ cat, price, margin: u.margin, form: formOf(u, cost) });

const GREETING = /^(assalomu?|salom|hello|hi|rahmat|raxmat|ok|ха|ha|yo[\u02BB'\u2018\u2019]?q|yaxshi|ассалому?|салом|раҳмат|рахмат|привет|здравствуйте|спасибо|да|нет)(?=$|[\s,.!])/iu;
const WORDS_FOR_SUM = /(^|\s)(ming|минг|тысяч[аи]?|million|миллион|yuz|юз)(\s|$)/iu;

const askWhat = (u: Prefs, t: Translator, ...lead: string[]): Turn => ({
  state: START,
  reply: {
    text: lines(...(lead.length > 0 ? lead : [bold(t("bot.what"))])),
    buttons: [...rows(popularCategories(u.lang).slice(0, 6).map((p) => ({ text: p.name, data: `c:${p.id}` })), 2), [{ text: t("bot.sample"), data: "e" }]],
  },
});

/** Birinchi uchrashuv: nima qilishi, nima saqlanishi va bitta savol. */
export function start(u: Prefs, first = false): Turn {
  const t = translator(u.lang);
  return first ? askWhat(u, t, esc(t("bot.welcome")), "", esc(t("bot.keeps")), "", bold(t("bot.what"))) : askWhat(u, t);
}

function askCost(u: Prefs, t: Translator, cat: number): Turn {
  const picked = pick(cat, u.lang);
  if (!picked) return askWhat(u, t);
  return {
    state: { ask: "cost", cat },
    reply: { text: lines(esc(t("bot.cost", { name: picked.name, p: pct(picked.commission) })), "", bold(t("bot.cost.ask"))), buttons: [[{ text: t("bot.new"), data: "n" }]] },
  };
}

function result(u: Prefs, t: Translator, cat: number, cost: number, sample = false): Turn {
  const q = quote(u, cat, cost);
  if (!q) return askWhat(u, t);
  if (!q.floor.ok) {
    const kind = q.floor.reason === "price_too_high" ? "res.big" : "res.none";
    return { state: { ask: "cost", cat }, reply: { text: lines(bold(t(kind)), esc(t(`${kind}.text`))), buttons: [[{ text: t("bot.new"), data: "n" }]] } };
  }
  const { best } = q;
  const id = `${cat}:${cost}`;
  const code = codeOf(u, cat, cost, best?.price ?? q.floor.price);
  const head = t("bot.for", { name: q.picked.name, cost: t.som(cost) });
  return {
    state: sample ? START : { ask: "price", cat, cost },
    reply: {
      text: lines(
        esc(sample ? `${t("bot.sample.mark")} ${head}` : head),
        bold(t("bot.atleast", { price: t.som(q.floor.price) })),
        esc(t("res.atleast.note")),
        "",
        best && esc(t("bot.suggest", { price: t.som(best.price), profit: t.som(breakdown(q.inputs, best.price).profit) })),
        best?.reduced && esc(t("res.suggest.reduced", { want: pct(u.margin), got: pct(best.margin) })),
        "",
        q.range && `<i>${esc(t("bot.assumed", { tax: pct(q.inputs.tax), ads: pct(u.ads), returns: u.returns / 100, litres: ASSUMED_LITRES, low: t.som(q.range.low), high: t.som(q.range.high) }))}</i>`,
        q.picked.selfDelivery && esc(t("bot.delivery")),
        "",
        !sample && esc(t("bot.try")),
      ),
      buttons: [
        [{ text: t("bot.more"), data: `m:${id}` }, { text: t("bot.cut"), data: `d:${id}` }],
        sample || !code ? [{ text: t(sample ? "bot.own" : "bot.new"), data: "n" }] : [{ text: t("bot.send"), send: code }, { text: t("bot.new"), data: "n" }],
      ],
    },
  };
}

function atPrice(u: Prefs, t: Translator, cat: number, cost: number, price: number): Turn {
  const q = quote(u, cat, cost);
  if (!q) return askWhat(u, t);
  const r = breakdown(q.inputs, price);
  const verdict = verdictOf(r);
  const text =
    verdict === "loss"
      ? [esc(t("cut.loss", { loss: t.som(-r.profit) })), q.floor.ok && esc(t("bot.need", { price: t.som(q.floor.price) }))]
      : [esc(t("bot.left", { profit: t.som(r.profit), p: pctNum(Math.trunc(r.margin / 100) * 100) })), verdict === "attention" && esc(t("bot.thin"))];
  return {
    state: { ask: "price", cat, cost },
    reply: {
      text: lines(bold(`${t("bot.at", { price: t.som(price) })}: ${t(`promo.${verdict}`).toLowerCase()}`), ...text),
      buttons: [[{ text: t("bot.more"), data: `m:${cat}:${cost}:${price}` }, { text: t("bot.new"), data: "n" }]],
    },
  };
}

/** Raqobatchilar narxi ro'yxat qilib yozilgan: oralig'i, o'rtasi va shu o'rtada qancha qolishi. */
function manyPrices(u: Prefs, t: Translator, cat: number, cost: number, prices: number[]): Turn {
  const s = spread(prices)!;
  const q = quote(u, cat, cost);
  const turn = atPrice(u, t, cat, cost, s.middle);
  if (!q || !turn.reply) return turn;
  const losing = s.used.filter((p) => breakdown(q.inputs, p).profit < 0).length;
  turn.reply.text = lines(
    bold(t("bot.many", { n: s.used.length, middle: t.som(s.middle) })),
    esc(t("bot.many.range", { low: t.som(s.low), high: t.som(s.high) })),
    s.odd.length > 0 && esc(t("bot.many.odd", { list: s.odd.map((p) => t.som(p)).join(", ") })),
    losing > 0 && esc(t(losing === s.used.length ? "bot.many.all" : "bot.many.loss", { n: losing })),
    "",
    turn.reply.text,
  );
  return turn;
}

function parts(t: Translator, inputs: CostInputs, price: number): string {
  const r = breakdown(inputs, price);
  return lines(
    bold(t("more.from", { price: t.som(price) })),
    ...COST_KEYS.filter((k) => r.parts[k] !== 0).map((k) => `${esc(t(`part.${k}`))}: ${num(r.parts[k])}`),
    bold(`${t(r.profit < 0 ? "part.loss" : "part.profit")}: ${t.som(r.profit)}`),
  );
}

/** Ulashilgan hisob: jo'natgan odamning taxminlari bilan, o'zgarishsiz. */
export function shared(code: string, u: Prefs): Reply | null {
  const s = decodeShare(code);
  const q = s && openShare(s, u.lang);
  if (!s || !q) return null;
  const t = translator(u.lang);
  return {
    text: lines(esc(t("bot.for", { name: q.picked.name, cost: t.som(s.form.cost) })), parts(t, q.inputs, s.price), "", `<i>${esc(t("card.note"))}</i>`),
    buttons: [[{ text: t("bot.open"), page: `/kalkulyator?h=${code}` }], [{ text: t("bot.own"), data: "n" }]],
  };
}

export function onText(state: State, text: string, u: Prefs): Turn {
  const t = translator(u.lang);
  const amount = parseAmount(text);
  if (state.ask === "price" && !amount) {
    const prices = parsePrices(text);
    if (prices) return manyPrices(u, t, state.cat, state.cost, prices);
  }
  if (state.ask === "cost") {
    if (amount?.unclear) return unclear(t, state, amount.som, (n) => `r:${state.cat}:${n}`);
    if (amount) return result(u, t, state.cat, amount.som);
  } else if (state.ask === "price" && amount) {
    if (amount.unclear) return unclear(t, state, amount.som, (n) => `s:${state.cat}:${state.cost}:${n}`);
    return atPrice(u, t, state.cat, state.cost, amount.som);
  }
  if (/^[\d\s.,]+$/.test(text.trim())) return state.ask === "what" ? askWhat(u, t) : { state, reply: { text: esc(t("bot.number")) } };
  const { name, amount: cost } = splitProduct(text);
  if (GREETING.test(name)) return { state, reply: { text: esc(t("bot.hello")) } };
  const found = searchCategories(name, 5).flatMap((c) => pickedCategory(c, u.lang) ?? []);
  if (found.length === 0 && (state.ask !== "what" || WORDS_FOR_SUM.test(name))) return { state, reply: { text: esc(t("bot.number")) } };
  if (found.length === 0) return askWhat(u, t, esc(t("bot.none")));
  return {
    state: START,
    reply: {
      text: bold(t("bot.which")),
      buttons: [
        ...found.map((c) => [{ text: `${c.name} (${c.path.split(", ").at(-1)})`.slice(0, 64), data: cost ? `r:${c.id}:${cost.som}` : `c:${c.id}` }]),
        [{ text: t("bot.new"), data: "n" }],
      ],
    },
  };
}
const unclear = (t: Translator, state: State, n: number, data: (n: number) => string): Turn => ({
  state,
  reply: { text: bold(t("bot.thousand")), buttons: [[{ text: t.som(n * 1_000), data: data(n * 1_000) }, { text: t.som(n), data: data(n) }]] },
});

export function onButton(state: State, data: string, u: Prefs): Turn {
  const t = translator(u.lang);
  const [kind, ...rest] = data.split(":");
  const nums = rest.map(Number);
  if (nums.some((n) => !Number.isSafeInteger(n) || n < 0)) return { state, reply: null };
  const [cat = 0, cost = 0, extra] = nums;
  switch (kind) {
    case "n": return { ...askWhat(u, t), fresh: true };
    case "e": return result(u, t, SAMPLE.cat, SAMPLE.cost, true);
    case "c": return askCost(u, t, cat);
    case "r": return result(u, t, cat, cost);
    case "s": return atPrice(u, t, cat, cost, Math.min(extra ?? 0, MAX_SOM));
  }
  if (kind !== "m" && kind !== "d") return { state, reply: null };
  const q = quote(u, cat, cost);
  if (!q) return askWhat(u, t);
  const now = q.best?.price ?? (q.floor.ok ? q.floor.price : cost);
  const next: State = { ask: "price", cat, cost };
  if (kind === "m") {
    const back = extra ? `s:${cat}:${cost}:${extra}` : `r:${cat}:${cost}`;
    return { state: next, reply: { text: parts(t, q.inputs, Math.min(extra || now, MAX_SOM)), buttons: [[{ text: t("bot.back"), data: back }]] } };
  }
  const chosen = extra && extra <= 9_000 ? extra : null;
  const buttons: Button[][] = [
    [500, 1_000, 1_500, 2_000, 3_000].map((p) => ({ text: pct(p), data: `d:${cat}:${cost}:${p}`, on: p === chosen })),
    [{ text: t("bot.back"), data: `r:${cat}:${cost}` }],
  ];
  if (!chosen) return { state: next, reply: { text: lines(esc(`${t("cut.from")}: ${t.som(now)}`), bold(t("cut.pick"))), buttons } };
  const c = comparePrices(q.inputs, now, discountedPrice(now, chosen));
  const most = maxDiscount(q.inputs, now);
  return {
    state: next,
    reply: {
      text: lines(
        bold(`${pct(chosen)}. ${t("cut.price", { price: t.som(c.after.price) })}`),
        esc(c.verdict === "loss" ? t("cut.loss", { loss: t.som(-c.after.profit) }) : t("cut.left", { now: t.som(c.after.profit), was: t.som(c.before.profit) })),
        c.salesTimes10 !== null && esc(c.salesTimes10 > 100 ? t("cut.times.many") : t("cut.times", { x: times10(c.salesTimes10) })),
        most !== null && esc(t("cut.max", { p: pct(most) })),
      ),
      buttons,
    },
  };
}

export const help = (u: Prefs): Reply => {
  const t = translator(u.lang);
  return { text: lines(esc(t("bot.help")), "", esc(t("bot.help.list")), "", esc(t("shop.readonly"))), buttons: [[{ text: t("bot.new"), data: "n" }]] };
};
export const pickLang = (u: Prefs): Reply => ({ text: bold(translator(u.lang)("bot.lang")), buttons: [LANGS.map((l) => ({ text: l.label, data: `l:${l.code}`, on: l.code === u.lang }))] });

const QUIET = [[23, 8], [22, 9], [0, 0]] as const;
/** Xabar sozlamasi: bitta savol, hozirgi tanlov ham yozuvda, ham tugmada. */
export function notices(u: Pick<User, "lang" | "notify" | "digest" | "quiet_from" | "quiet_to">): Reply {
  const t = translator(u.lang);
  const now = u.notify === 0 ? "off" : u.digest === 1 ? "daily" : "now";
  const hours = (from: number, to: number) => (from === to ? t("bot.quiet.none") : t("bot.quiet.hours", { from, to }));
  return {
    text: lines(bold(t("bot.notice")), esc(t(`bot.notice.${now}.text`)), now !== "off" && u.quiet_from !== u.quiet_to && esc(t("bot.quiet.text", { from: u.quiet_from, to: u.quiet_to }))),
    buttons: [
      ...(["now", "daily", "off"] as const).map((k) => [{ text: t(`bot.notice.${k}`), data: `h:${k}`, on: k === now }]),
      ...(now === "off" ? [] : [QUIET.map(([from, to]) => ({ text: hours(from, to), data: `j:${from}:${to}`, on: from === u.quiet_from && to === u.quiet_to }))]),
    ],
  };
}
/** Tugma bosilganda saqlanadigan o'zgarish. Tushunarsiz bo'lsa null. */
export function noticePatch(data: string): Partial<Pick<User, "notify" | "digest" | "quiet_from" | "quiet_to">> | null {
  if (data === "h:off") return { notify: 0 };
  if (data === "h:now") return { notify: 1, digest: 0 };
  if (data === "h:daily") return { notify: 1, digest: 1 };
  const q = QUIET.find(([from, to]) => data === `j:${from}:${to}`);
  return q ? { quiet_from: q[0], quiet_to: q[1] } : null;
}

const SURE_MINUTES = 10;
/** Eski "ha" tugmasi tasodifan bosilsa ham hech narsa o'chmaydi: tugmada so'ralgan vaqt turadi. */
export const askErase = (u: Prefs, now = Date.now()): Reply => {
  const t = translator(u.lang);
  return { text: lines(bold(t("bot.erase")), esc(t("bot.erase.text"))), buttons: [[{ text: t("bot.erase.no"), data: "z" }, { text: t("bot.erase.yes"), data: `x:${Math.floor(now / 60_000)}` }]] };
};
export const eraseConfirmed = (data: string, now = Date.now()) => {
  const at = Number(data.slice(2));
  const age = Math.floor(now / 60_000) - at;
  return data.startsWith("x:") && Number.isSafeInteger(at) && age >= 0 && age <= SURE_MINUTES;
};
