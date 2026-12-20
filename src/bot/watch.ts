import { advisedPrice, isFresh, type Advice } from "@/core/advice";
import { closeness, doubt, isFarPrice } from "@/core/match";
import type { Db } from "@/db";
import { ownerRepo, type OwnerRepo, type Product, type Rival, type User } from "@/db/repo";
import { translator, type Translator } from "@/i18n";
import { adviceText, fromLine } from "@/i18n/advice";
import { rivalLabel } from "@/server/rival-shop";
import { kinReader, worthReader } from "@/server/kin";
import { adviceFor, advices, hasLink, recordRival, rivalLink } from "@/server/watch";
import { tashkentDay } from "@/tariffs";
import { searchCategories } from "@/tariffs/search";
import { digestDue, isQuiet } from "./alerts";
import { parseAmount, splitProduct } from "./amount";
import { bold, esc, START, type Button, type Reply, type State, type Turn } from "./flow";
import { shop } from "./shop";

/** Raqobatchi va tavsiya suhbati. Narxni odam yozadi yoki kengaytma o'qiydi, bot Uzum sahifasini o'zi ochmaydi. */
const SHOWN = 8;
const text = (...list: (string | null | false)[]) => list.filter((x) => typeof x === "string").join("\n");
const nameOf = (p: Pick<Product, "title" | "variant">) => (p.variant ? `${p.title}, ${p.variant}` : p.title);
const rivalName = rivalLabel;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 59)}…` : s);
const keep = (state: State, reply: Reply): Turn => ({ state, reply, fresh: true });

/** Bitta tovar bo'yicha maslahat: hozirgi narx, nima qilish kerak, nega. */
function card(db: Db, u: User, p: Product, lead?: string, next?: Rival): Reply {
  const t = translator(u.lang);
  const repo = ownerRepo(db, u.id);
  const rivals = repo.rivals(p.id);
  const products = repo.products();
  const market = worthReader(products, kinReader(products))(p);
  const advice = adviceFor(u, p, rivals, repo.changes(20, p.id), new Date(), market);
  // Bozordan chiqqan narxning yonida qaysi do'konlardan ekani turadi.
  const source = market !== null && (("by" in advice && advice.by) || (advice.kind === "fair" && advice.rival === null)) ? t("worth.from", { list: fromLine(t, market.from) }) : null;
  const said = adviceText(t, advice) ?? fallback(t, advice, rivals.length);
  const price = advisedPrice(advice);
  const sharp = advice.kind === "ask" && advice.prev !== null ? rivals.find((r) => r.price === advice.rival && r.prev === advice.prev) : undefined;
  return {
    text: text(lead ? esc(lead) : null, esc(nameOf(p)), esc(t("bot.adv.now", { price: t.som(p.price) })), "", bold(said.head), esc(said.text), source && esc(source), price !== null && (advice.kind === "move" || advice.kind === "fair") && `\n${esc(t("bot.adv.hand"))}`),
    buttons: [
      ...(sharp ? [[{ text: t("advice.trust"), data: `y:${sharp.id}` }, { text: t("rival.update"), data: `v:${sharp.id}` }]] : []),
      [...(price === null ? [] : [{ text: t(advice.kind === "move" || advice.kind === "fair" ? "bot.copy.advice" : "bot.copy"), copy: String(price) }]), { text: t("bot.more"), page: `/tg?to=/dokon/${p.id}` }],
      ...(next ? [[{ text: cut(t("bot.rival.next", { name: rivalName(next) })), data: `v:${next.id}` }]] : []),
      [{ text: t("bot.adv.title"), data: "t:0" }],
    ],
  };
}
function fallback(t: Translator, a: Advice, rivals: number): { head: string; text: string } {
  if (a.kind === "no_data") return { head: t("bot.adv.nodata"), text: t("bot.adv.nodata.text") };
  if (a.kind === "no_price") return { head: t("res.none"), text: t("res.none.text") };
  return rivals === 0 && a.kind === "no_rival" ? { head: t("bot.adv.norival"), text: t("bot.adv.how") } : { head: t("advice.stay"), text: t("bot.adv.fine") };
}

const ORDER: Partial<Record<Advice["kind"], number>> = { ask: 0, below_floor: 1, move: 2, fair: 2, far: 3 };
/** Nima qilish kerak bo'lgan tovarlar, eng ko'p sotilgani oldinda. */
export function adviceList(db: Db, u: User): Reply {
  const t = translator(u.lang);
  const repo = ownerRepo(db, u.id);
  const products = repo.products();
  if (products.length === 0) return shop(db, u);
  const all = advices(repo, u, products);
  const todo = products
    .flatMap((p) => { const { advice } = all.get(p.id)!; return ORDER[advice.kind] === undefined ? [] : [{ p, advice }]; })
    .sort((a, b) => ORDER[a.advice.kind]! - ORDER[b.advice.kind]! || (b.p.sold30 ?? 0) - (a.p.sold30 ?? 0));
  const watched = [...all.values()].some((x) => x.watched > 0);
  const line = ({ p, advice }: (typeof todo)[number]) =>
    esc(advice.kind === "move" || advice.kind === "fair" ? t("bot.adv.line", { name: nameOf(p), now: t.som(p.price), price: t.som(advice.price) }) : `${nameOf(p)}: ${lower(adviceText(t, advice)!.head)}`);
  return {
    text: text(
      bold(t(todo.length > 0 ? "bot.adv.title" : "bot.adv.none")),
      ...todo.slice(0, SHOWN).map(line),
      todo.length > SHOWN && esc(t("bot.alerts.more", { n: todo.length - SHOWN })),
      !watched && `\n${esc(t("bot.adv.how"))}`,
    ),
    buttons: [...todo.slice(0, SHOWN).map(({ p }) => [{ text: cut(nameOf(p)), data: `a:${p.id}` }]), [{ text: t("bot.shop.open"), page: "/tg" }]],
  };
}

/** Havoladagi nomga o'xshash tovarlar oldinda, qolgani ko'p sotilgani bo'yicha. */
function choose(u: User, products: Product[], state: State, name: string): Turn {
  const t = translator(u.lang);
  const like = (p: Product) => closeness(nameOf(p), name);
  const list = [...products].sort((a, b) => like(b) - like(a) || (b.sold30 ?? 0) - (a.sold30 ?? 0));
  const buttons: Button[][] = list.slice(0, SHOWN).map((p) => [{ text: cut(nameOf(p)), data: `o:${p.id}` }]);
  return keep(state, { text: text(bold(t("ext.for")), list.length > SHOWN && esc(t("bot.rival.type"))), buttons });
}

const askPrice = (t: Translator, state: State, name: string, url: string | null): Turn =>
  keep(state, { text: bold(t("bot.rival.price", { name })), ...(url && { buttons: [[{ text: t("rival.open"), url }]] }) });

const staleOf = (repo: OwnerRepo, now = Date.now()) => {
  const muted = new Set(repo.products().filter((p) => p.muted).map((p) => p.id));
  return repo.rivals().filter((r) => !isFresh(r, now) && !muted.has(r.product_id));
};

type RivalState = Extract<State, { ask: "rival" }>;
/**
 * Boshqa tovar yoki yanglish yozilgan narx tavsiyani buzadi, shuning uchun shubhali bo'lsa so'raymiz.
 * O'zimiz rad etmaymiz: sababini aytamiz, qarorni odam qiladi.
 */
function confirm(t: Translator, s: RivalState, why: string, check: number, only: boolean): Turn {
  const second = check > 0 ? { text: t("bot.check.price"), data: "p:0" } : only ? { text: t("bot.check.no"), data: "t" } : { text: t("bot.check.other"), data: "g:0" };
  return keep({ ...s, check }, { text: text(esc(why), bold(t(check > 0 ? "bot.check.right" : "bot.check.add"))), buttons: [[{ text: t(check > 0 ? "bot.check.yes" : "bot.check.anyway"), data: `i:${check}` }, second]] });
}
/** Tovar ham, narx ham ma'lum bo'lsa yozadi. Yetishmaganini yoki shubhalisini so'raydi. */
function proceed(db: Db, u: User, s: RivalState, price: number | null, priceSure = false): Turn {
  const t = translator(u.lang);
  const repo = ownerRepo(db, u.id);
  const link = rivalLink(s.url)!;
  const product = s.product === undefined ? undefined : repo.product(s.product);
  if (!product) return choose(u, repo.products(), { ask: "rival", url: s.url, ...(price !== null && { price }) }, link.name);
  const title = link.name || t("rival.name");
  const now: RivalState = { ask: "rival", url: s.url, product: product.id, ...(price !== null && { price }), ...(s.sure && { sure: true }) };
  const other = s.sure ? null : doubt(nameOf(product), link.name);
  if (other) return confirm(t, now, t(`bot.check.${other}`, { name: title, own: nameOf(product) }), 0, repo.products().length === 1);
  if (price === null) return askPrice(t, now, title, link.url);
  if (!priceSure && isFarPrice(product.price, price)) return confirm(t, now, t("bot.check.far", { price: t.som(price), own: t.som(product.price) }), price, false);
  const id = repo.addRival(product.id, { external_product: link.product, external_sku: link.sku, url: link.url, title, seller: null, price, in_stock: true, source: "hand" });
  if (id === null) return keep(START, { text: esc(t("rival.full")), buttons: [[{ text: t("bot.more"), page: `/tg?to=/dokon/${product.id}` }]] });
  return keep(START, card(db, u, product, t("bot.rival.saved", { name: title, price: t.som(price) })));
}
function update(db: Db, u: User, id: number, price: number): Turn | null {
  const t = translator(u.lang);
  const repo = ownerRepo(db, u.id);
  if (!recordRival(db, u.id, id, { price, in_stock: true, source: "hand" })) return null;
  const r = repo.rival(id)!;
  return keep(START, card(db, u, repo.product(r.product_id)!, t("bot.rival.saved", { name: rivalName(r), price: t.som(price) }), staleOf(repo)[0]));
}
const given = (db: Db, u: User, state: State, price: number): Turn | null =>
  state.ask === "rival" && state.product !== undefined ? proceed(db, u, state, price) : state.ask === "newprice" ? update(db, u, state.rival, price) : null;

const YES = /^(ha|xa|да|ҳа|ha,? to[\u02BB'\u2018\u2019`]?g[\u02BB'\u2018\u2019`]?ri)[.!]*$/iu;
const approve = (db: Db, u: User, s: RivalState, check: number): Turn =>
  check > 0 ? proceed(db, u, { ...s, sure: true }, check, true) : proceed(db, u, { ...s, sure: true }, s.price ?? null);
/** Havola yoki raqobatchi haqidagi savolga javob bo'lsa, shu yerda hal bo'ladi. Aks holda null: gap hisob haqida. */
export function onWatchText(db: Db, u: User, state: State, message: string): Turn | null {
  const t = translator(u.lang);
  const repo = ownerRepo(db, u.id);
  if (hasLink(message)) {
    const link = rivalLink(message);
    if (!link) return keep(START, { text: esc(t("rival.badlink")) });
    const products = repo.products();
    if (products.length === 0) {
      const connect = shop(db, u);
      return keep(START, { text: `${esc(t("bot.rival.shop"))}\n\n${connect.text}`, buttons: connect.buttons });
    }
    const mine = products.filter((p) => p.marketplace === "uzum" && p.external_product === link.product);
    const own = mine.find((p) => p.external_sku === link.sku) ?? mine[0];
    if (own) return keep(START, card(db, u, own, t("ext.own")));
    // "havola 104 000": narx ham shu xabarda.
    const amount = parseAmount(message.replace(/\S*(?:uzum\.uz\/|https:\/\/)\S*/i, " "));
    const known = repo.rivals().filter((r) => (link.product === null ? r.url === link.url : r.external_product === link.product && r.external_sku === link.sku));
    const product = products.length === 1 ? products[0] : known.length === 1 ? products.find((p) => p.id === known[0]!.product_id) : undefined;
    return proceed(db, u, { ask: "rival", url: link.url, ...(product && { product: product.id }) }, amount && !amount.unclear ? amount.som : null);
  }
  // "Ha" deb yozsa ham tugmani bosgandek bo'ladi.
  if (state.ask === "rival" && state.check !== undefined && YES.test(message.trim())) return approve(db, u, state, state.check);
  if (state.ask === "rival" && state.product === undefined) {
    // Tovarni tanlamay narxni yozib yuborsa, narx yo'qolmaydi: faqat tovar qayta so'raladi.
    const early = parseAmount(message);
    if (early && !early.unclear) return proceed(db, u, state, early.som);
    const want = message.trim().toLowerCase();
    const found = repo.products().filter((p) => nameOf(p).toLowerCase().includes(want));
    return found.length > 0 ? choose(u, found, state, "") : null;
  }
  if (state.ask !== "rival" && state.ask !== "newprice") return null;
  const amount = parseAmount(message);
  // Boshqa tovar yozilgan bo'lsa, hisobga o'tamiz. "Qimmat ekan" kabi gapda esa savol joyida turadi.
  const other = splitProduct(message);
  if (!amount) return other.amount || (/\p{L}/u.test(message) && searchCategories(other.name, 1).length > 0) ? null : keep(state, { text: esc(t("bot.number")) });
  if (amount.unclear) return keep(state, { text: bold(t("bot.thousand")), buttons: [[amount.som * 1_000, amount.som].map((n) => ({ text: t.som(n), data: `u:${n}` }))] });
  return given(db, u, state, amount.som) ?? keep(START, { text: esc(t("bot.gone")) });
}

/** Shu moduldagi tugmalar. Boshqasi bo'lsa null. */
export function onWatchButton(db: Db, u: User, state: State, data: string): Turn | null {
  const t = translator(u.lang);
  const repo = ownerRepo(db, u.id);
  const [kind, raw] = data.split(":");
  const id = Number(raw ?? 0);
  if (!"taovyuigp".includes(kind!) || kind!.length !== 1 || !Number.isSafeInteger(id) || id < 0) return null;
  const gone = keep(START, { text: esc(t("bot.gone")) });
  switch (kind) {
    case "t": return { state: START, reply: adviceList(db, u), ...(raw === undefined && { fresh: true }) };
    case "a": {
      const p = repo.product(id);
      return p ? { state: START, reply: card(db, u, p) } : gone;
    }
    case "o": return state.ask !== "rival" ? keep(START, { text: esc(t("bot.rival.again")) }) : repo.product(id) ? proceed(db, u, { ask: "rival", url: state.url, product: id }, state.price ?? null) : gone;
    case "i": return state.ask === "rival" && state.product !== undefined ? approve(db, u, state, id) : keep(START, { text: esc(t("bot.rival.again")) });
    case "g": return state.ask === "rival" ? proceed(db, u, { ask: "rival", url: state.url }, state.price ?? null) : keep(START, { text: esc(t("bot.rival.again")) });
    case "p": return state.ask === "rival" && state.product !== undefined ? proceed(db, u, { ask: "rival", url: state.url, product: state.product, sure: true }, null) : keep(START, { text: esc(t("bot.rival.again")) });
    case "v": {
      const r = repo.rival(id);
      return r ? askPrice(t, { ask: "newprice", rival: id }, rivalName(r), r.url) : gone;
    }
    case "y": {
      const r = repo.rival(id);
      if (!r || !repo.trustRival(id)) return gone;
      return { state: START, reply: card(db, u, repo.product(r.product_id)!, undefined, staleOf(repo)[0]) };
    }
    default: return (id > 0 ? given(db, u, state, id) : null) ?? keep(START, { text: esc(t("bot.rival.again")) });
  }
}

export interface Nudge { userId: number; telegramId: number; reply: Reply }
const EVERY = 3 * 24 * 3_600_000;
/** Eskirgan raqobatchi narxlari haqida ertalab, uch kunda ko'pi bilan bir marta. */
export function nudges(db: Db, now = new Date()): Nudge[] {
  const users = db.prepare("SELECT * FROM users WHERE telegram_id IS NOT NULL AND notify = 1 AND (nudged_on IS NULL OR nudged_on <= ?) AND id IN (SELECT s.user_id FROM rivals r JOIN products p ON p.id = r.product_id JOIN shops s ON s.id = p.shop_id)").all(tashkentDay(new Date(now.getTime() - EVERY))) as User[];
  return users.flatMap((u): Nudge[] => {
    if (isQuiet(now, u.quiet_from, u.quiet_to) || !digestDue(now, u.quiet_from, u.quiet_to)) return [];
    const stale = staleOf(ownerRepo(db, u.id), now.getTime());
    if (stale.length === 0) return [];
    const t = translator(u.lang);
    return [{
      userId: u.id,
      telegramId: u.telegram_id!,
      reply: { text: `${bold(t("bot.stale", { n: stale.length }))}\n${esc(t("bot.stale.text"))}`, buttons: stale.slice(0, 5).map((r) => [{ text: cut(`${rivalName(r)}, ${t.som(r.price)}`), data: `v:${r.id}` }]) },
    }];
  });
}
export const markNudged = (db: Db, userId: number, now = new Date()) => void db.prepare("UPDATE users SET nudged_on = ? WHERE id = ?").run(tashkentDay(now), userId);
