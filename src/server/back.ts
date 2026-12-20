import { isPlan } from "@/core/plans";
import { after } from "next/server";
import { z } from "zod";
import { RULES } from "@/core/advice";
import { MARKETS, MAX_FILE, MAX_SHOPS } from "@/core/market";
import { MAX_SOM } from "@/core/money";
import { db } from "@/db";
import { createGuest, ownerRepo, userByTelegram, type Lang, type OwnerRepo, type Product, type Rival, type SavedView, type Shop, type User } from "@/db/repo";
import { isLang, translator, type MessageKey } from "@/i18n";
import { storedMarket, type MarketPack } from "@/market";
import { storedRates, type Rates } from "@/market/cbu";
import type { Health } from "@/collect/store";
import { importTable, movePrice } from "@/sync/table";
import { keyContext, raiseAlerts, readFirst } from "@/sync/shop";
import { category, tashkentDay } from "@/tariffs";
import { createUzumReader, UzumError } from "@/uzum/client";
import { briefs, context, isModule, run, type Brief, type Context, type Result } from "@/analysis";
import { VIEW_PATH } from "@/analysis/arrange";
import { board } from "./board";
import { missingCosts } from "./costs";
import { seal, unseal, verifyInitData } from "./crypto";
import { foundOf, type Found } from "./lookup";
import { exportCsv, exportRivals, readCosts, readRivals } from "./csv";
import { createDevice, devices, removeDevice } from "./devices";
import { FOE_DAYS, foesOf } from "./foes";
import { allow } from "./limit";
import { rivalRows, shopView } from "./overview";
import { marketTypes } from "./market-view";
import type { LivePrices } from "@/demo/build";
import { DEMO_GOODS, DEMO_PAGES, DEMO_URLS } from "@/demo/urls";
import { demoKinHeld, kinBoard, kinReader, kinStanding, worthReader, type DemoKin, type KinView } from "./kin";
import type { Quote } from "./ready";
import { demandOf, nearOffers, offerAtId, offersOf, pricesOf, quoteOf, searchTitle, shopsHealth, type OffersView } from "./offers";
import { aliasOf } from "@/names";
import { productProps } from "./product-props";
import { moveFrom } from "./guest";
import { askedBy, closeSession, createAsk, createKeepLink, openSession, peekLoginLink, sessionUser, spendAsk, useLoginLink as spendLoginLink } from "./session";
import { statistics, statsFrom, type Stats } from "./stats";
import { COLUMNS, fileRows, openTable, tableItems, type Column, type ColumnMap, type Table } from "./table";
import { importRivalRows } from "./rival-file";
import { advices, readLink, recordRival, rivalLink } from "./watch";

/**
 * Bazaga tegadigan hamma ish shu yerda. Sahifa va tugmalar uni `api` orqali chaqiradi:
 * bitta serverda to'g'ridan-to'g'ri, sayt alohida joyda tursa ichki manzil orqali.
 * Kim so'rayotgani har safar kirish belgisidan aniqlanadi, chaqiruvchi aytgan raqamga ishonilmaydi.
 */
export interface Caller {
  token: string | null;
  /** Odam tanlagan til. null: akkauntidagi til. */
  lang: Lang | null;
  ip: string | null;
}
export interface Outcome {
  ok: boolean;
  error?: MessageKey;
  count?: number;
  skipped?: number[];
  /** Qo'shilgan tovar. */
  id?: number;
}
export interface TableLook {
  error?: MessageKey;
  table?: { head: string[]; sample: string[][]; map: ColumnMap; count: number; skipped: string[]; skippedCount: number };
}
/** Forma: matn maydonlari va bitta fayl, base64. */
export interface Sent {
  fields: Record<string, string>;
  file: string | null;
}
/** Shifrlangan kalit sahifalarga berilmaydi. */
export type ShopInfo = Pick<Shop, "id" | "marketplace" | "name" | "commission" | "delivery" | "status" | "synced_at"> & { /** Kalitsiz: tovarlarini egasi kiritadi. */ byHand: boolean };
export type Entered = { state: "in"; session: string; lang: Lang } | { state: "other"; from: string; to: string } | { state: "no" } | { state: "busy" };
/** Saytdan boshlangan kirish: botda hali tasdiqlanmagan (`wait`) yoki yozgan tovarlari akkauntga sig'maydi (`full`). */
export type Asked = Entered | { state: "wait"; code: number } | { state: "full" };

interface Owner {
  user: User;
  repo: OwnerRepo;
}
const fail = (error: MessageKey): Outcome => ({ ok: false, error });
const OK: Outcome = { ok: true };
const info = ({ id, marketplace, name, commission, delivery, status, synced_at, key_cipher }: Shop): ShopInfo => ({ id, marketplace, name, commission, delivery, status, synced_at, byHand: key_cipher === null });

function who(token: string | null): Owner | null {
  const id = token ? sessionUser(db(), token) : null;
  if (id === null) return null;
  const repo = ownerRepo(db(), id);
  const user = repo.user();
  return user ? { user, repo } : null;
}
/** Kirmagan odamga null. */
const mine = <A extends unknown[], R>(job: (o: Owner, c: Caller, ...args: A) => R) =>
  async (c: Caller, ...args: A): Promise<Awaited<R> | null> => {
    const o = who(c.token);
    return o ? await job(o, c, ...args) : null;
  };
/** Bitta so'rov ichida narx tarixi ikki marta o'qilmaydi. */
function historyOnce(repo: OwnerRepo) {
  const seen = new Map<number, ReturnType<OwnerRepo["history"]>>();
  return (id: number) => seen.get(id) ?? seen.set(id, repo.history(id)).get(id)!;
}
/** Odam qo'lda bunchalik tez saqlay olmaydi. */
const calm = (o: Owner) => allow(`do:${o.user.id}`, 120);
/** Egasi raqamni o'zgartirgach holatlar qayta hisoblanadi, lekin xabar yuborilmaydi. */
function settle(o: Owner) {
  for (const shop of o.repo.shops()) raiseAlerts(db(), shop, new Date().toISOString(), true);
}

const Settings = z.object({
  tax_regime: z.enum(["yatt", "self", "company", "unknown"]),
  payout: z.enum(["biweekly", "weekly", "daily", "urgent"]),
  ads: z.int().min(0).max(5_000),
  returns: z.int().min(0).max(5_000),
  margin: z.int().min(100).max(6_000),
  notify: z.union([z.literal(0), z.literal(1)]),
  digest: z.union([z.literal(0), z.literal(1)]),
  step: z.int().min(100).max(5_000),
  quiet_from: z.int().min(0).max(23),
  quiet_to: z.int().min(0).max(23),
}).partial().strict();
export type SettingsPatch = z.infer<typeof Settings>;

const day = z.iso.date();
const ItemPatch = z.object({
  cost: z.int().min(1).max(MAX_SOM),
  litres: z.int().min(1).max(10_000).nullable(),
  category_id: z.int().nullable(),
  old_price: z.int().min(1).max(MAX_SOM).nullable(),
  discount_start: day.nullable(),
  link: z.string().trim().min(1).max(600),
}).partial().strict();
export type ItemValues = z.infer<typeof ItemPatch>;
const money = z.int().min(1).max(MAX_SOM);
const isId = (v: unknown): v is number => Number.isSafeInteger(v);

const Terms = z.object({
  market: z.enum(MARKETS),
  name: z.string().trim().max(80),
  commission: z.string().trim().regex(/^\d{1,2}([.,]\d{1,2})?$/).transform((v) => Math.round(Number(v.replace(",", ".")) * 100)),
  delivery: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().min(1)).transform(Number).pipe(z.int().max(MAX_SOM)),
});
/** Qo'lda yozilgan bitta tovar va uning raqobatchilari. */
const Good = z.object({
  market: z.enum(MARKETS),
  title: z.string().trim().min(1).max(200),
  price: money,
  cost: money.nullable(),
  category_id: z.int().nullable(),
  commission: z.int().min(0).max(9_000).nullable(),
  delivery: z.int().min(0).max(MAX_SOM).nullable(),
  /** Uzumdagi o'z sahifasi. Bo'lsa, reytingi va buyurtmasi shundan o'qiladi. */
  link: z.string().trim().max(600).default(""),
  rivals: z.array(z.object({ name: z.string().trim().max(120), price: money })).max(5),
}).strict();
export type GoodValues = z.input<typeof Good>;
const Columns = z.partialRecord(z.enum(COLUMNS), z.int().min(0).max(99));

const fileOf = (s: Sent) => (s.file ? Buffer.from(s.file, "base64") : null);
function tableFrom(s: Sent): Table | null {
  const file = fileOf(s);
  const text = s.fields.text ?? "";
  if (file && file.length > 0) return file.length > MAX_FILE ? null : openTable({ file });
  return text.trim() && text.length <= MAX_FILE ? openTable({ text }) : null;
}
/** Ustunlarni odam almashtirgan bo'lsa o'shaniki, bo'lmasa nomidan topilgani. */
function mapFrom(s: Sent, table: Table): ColumnMap {
  try {
    const own = s.fields.map ? Columns.safeParse(JSON.parse(s.fields.map)) : null;
    return own?.success ? (own.data as Partial<Record<Column, number>>) : table.map;
  } catch {
    return table.map;
  }
}

/** Tovar uchun do'konlarda topilgani. Nomi tushunarsiz yozilgan bo'lsa, aniqlangan nomi bilan ham qidirilgan. */
const found = (p: Product, rivals: Pick<Rival, "url">[]) => offersOf(p, rivals, undefined, aliasOf(db(), searchTitle(p)));
const Params = z.record(z.string().max(20), z.string().max(60)).refine((v) => Object.keys(v).length <= 20);
/** Tahlil uchun hamma ma'lumot. Faqat shu odamniki va ochiq bozor ma'lumoti. */
function analysisOf(o: Owner, c: Caller, params: Record<string, string>): Context {
  const now = new Date();
  const from = statsFrom(now);
  const rivals = o.repo.rivals();
  const own = Map.groupBy(rivals, (r) => r.product_id);
  return context({
    user: o.user, products: o.repo.products(), history: historyOnce(o.repo), changes: o.repo.changes(10_000), sales: o.repo.sales(from), read: o.repo.salesRead(from), rivals,
    offers: (p) => found(p, own.get(p.id) ?? []).list, demand: demandOf(), kin: kinReader(o.repo.products(), now), near: (brands) => nearOffers(brands, now),
    market: storedMarket(db()), rates: storedRates(db()), now, params, t: translator(c.lang ?? o.user.lang),
  });
}
const accountName = (u: Pick<User, "id" | "name">) => u.name ?? `#${u.id}`;
/** IP noma'lum bo'lsa, hamma uchun bitta kengroq chegara. */
const allowVisitor = (c: Caller, what: string, perMinute: number) => (c.ip ? allow(`${what}:${c.ip}`, perMinute) : allow(`${what}:all`, perMinute * 20));
/**
 * Brauzerda boshqa akkaunt ochiq tursa, uni jim almashtirmaymiz: begona havola odamni o'z akkauntiga kiritib,
 * keyin ulangan do'konni qo'lga olishi mumkin. Almashtirish uchun rozilik kerak.
 */
function otherAccount(c: Caller, userId: number): Entered | null {
  const now = who(c.token);
  return !now || now.user.id === userId ? null : { state: "other", from: accountName(now.user), to: accountName(ownerRepo(db(), userId).user()!) };
}
const enter = (userId: number): Entered => ({ state: "in", session: openSession(db(), userId), lang: ownerRepo(db(), userId).user()?.lang ?? "uz" });

export const back = {
  // Kirish
  async enterByLink(c: Caller, token: string, agree: boolean): Promise<Entered> {
    if (!allowVisitor(c, "kirish", 10)) return { state: "busy" };
    const known = peekLoginLink(db(), token);
    const other = known === null || agree ? null : otherAccount(c, known);
    if (other) return other;
    const id = spendLoginLink(db(), token);
    return id === null ? { state: "no" } : enter(id);
  },
  async enterByTelegram(c: Caller, initData: string, agree: boolean): Promise<Entered> {
    if (!allowVisitor(c, "tg", 20)) return { state: "busy" };
    const tg = verifyInitData(initData, process.env.BOT_TOKEN ?? "");
    if (!tg) return { state: "no" };
    const user = userByTelegram(db(), tg.id, tg.language_code === "ru" ? "ru" : "uz", typeof tg.first_name === "string" ? tg.first_name : undefined);
    return (agree ? null : otherAccount(c, user.id)) ?? enter(user.id);
  },
  /** Saytning o'zidan kirish: botga beriladigan belgi, brauzerda qoladigan sir va ikkalasida bir xil ko'rinadigan raqam. */
  async askEnter(c: Caller): Promise<{ ask: string; secret: string; code: number } | null> {
    return allowVisitor(c, "kirish-sorov", 20) ? createAsk(db()) : null;
  },
  /** Brauzer o'z sirini ko'rsatib so'raydi: botda tasdiqlandimi. */
  async askedEnter(c: Caller, secret: string, agree: boolean): Promise<Asked> {
    // Bitta manzil ortida ko'p odam bo'lishi mumkin. Sirni taxmin qilib bo'lmaydi, shuning uchun chegara keng.
    if (!allowVisitor(c, "kirish-kutish", 300)) return { state: "busy" };
    const got = typeof secret === "string" && secret.length <= 100 ? askedBy(db(), secret) : undefined;
    if (!got) return { state: "no" };
    if (got.user_id === null) return { state: "wait", code: got.code };
    const now = who(c.token);
    if (now?.user.guest) {
      // So'ragan ham, tasdiqlagan ham shu odam: kirmasdan yozganlari akkauntiga o'tadi.
      const user = ownerRepo(db(), got.user_id).user();
      if (user && moveFrom(db(), now.user.id, user) === "full") return { state: "full" };
    } else if (!agree) {
      const other = otherAccount(c, got.user_id);
      if (other) return other;
    }
    spendAsk(db(), secret);
    return enter(got.user_id);
  },
  /** Kirmagan odam tovar saqlamoqchi: unga shu brauzerga bog'langan vaqtinchalik joy ochiladi. */
  async begin(c: Caller): Promise<Entered> {
    if (who(c.token)) return { state: "no" };
    if (!allowVisitor(c, "mehmon", 5)) return { state: "busy" };
    const id = createGuest(db(), c.lang ?? "uz");
    return id === null ? { state: "busy" } : enter(id);
  },
  async leave(c: Caller): Promise<boolean> {
    if (c.token) closeSession(db(), c.token);
    return true;
  },

  // Sahifalar
  /** Ochiq statistika: shaxsiy emas, kirmagan odam ham ko'radi. */
  async market(_: Caller): Promise<MarketPack> {
    return storedMarket(db());
  },
  /** Manbalar sahifasi: o'lchangan holat va kurs. Shaxsiy narsa yo'q. */
  async sources(_: Caller): Promise<{ shops: Health[]; rates: Rates }> {
    return { shops: shopsHealth(), rates: storedRates(db()) };
  },
  /** "Shu tovar bozorda necha pul": javob bazadagi sahifalardan, do'konlarga so'rov ketmaydi. null: juda tez so'ralyapti. */
  async quote(c: Caller, q: string): Promise<Quote | null> {
    return typeof q === "string" && allowVisitor(c, "narx", 60) ? quoteOf(q.trim().slice(0, 120)) : null;
  },
  /** Namuna tovarlarining Uzumdagi rasmi va o'xshashlari. */
  async demoKin(_: Caller): Promise<DemoKin> {
    return demoKinHeld(DEMO_GOODS);
  },
  /** Namuna do'kondagi sahifalarning kuzatuvdagi narxi va tarixi. */
  async demoPrices(_: Caller): Promise<LivePrices> {
    return pricesOf(DEMO_URLS);
  },
  me: mine((o) => ({ user: { ...o.user, telegram_id: null } as User, unseen: o.repo.unseen(), shops: o.repo.shops().map(info) })),
  shopPage: mine((o) => {
    const now = new Date();
    const from = statsFrom(now);
    const products = o.repo.products();
    const history = historyOnce(o.repo);
    const kin = kinReader(products, now);
    return {
      shops: o.repo.shops().map(info), resting: o.repo.resting(),
      // Faqat raqobatchisi yo'q do'konda kerak: u yerda bozor narxi allaqachon topilgan bo'lishi mumkin.
      found: o.repo.rivals().length > 0 ? 0 : products.slice(0, 500).filter((p) => found(p, []).list.some((x) => x.same && !x.odd && x.inStock)).length,
      ...shopView({ user: o.user, products, history, changes: [], sales: o.repo.sales(from), read: o.repo.salesRead(from), advices: advices(o.repo, o.user, products, now, kin), rivals: o.repo.rivals(), kin }, now),
    };
  }),
  marketPage: mine((o, c) => {
    const now = new Date();
    const [products, rivals] = [o.repo.products(), o.repo.rivals()];
    const kin = kinReader(products, now);
    return {
      shops: o.repo.shops().length, rows: rivalRows(products, rivals, now, demandOf()), kin: kinBoard(products, kin), standing: kinStanding(products, kin),
      foes: foesOf(products, rivals, historyOnce(o.repo), (id) => o.repo.rivalHistory(id, FOE_DAYS + 1), now), market: marketTypes(storedMarket(db()), products, c.lang ?? o.user.lang),
    };
  }),
  itemPage: mine((o, c, id: number) => {
    const p = isId(id) ? o.repo.product(id) : undefined;
    if (!p) return { item: null, offers: null as OffersView | null, kin: null as KinView | null };
    const from = statsFrom(new Date());
    const products = o.repo.products(), kin = kinReader(products);
    return { offers: found(p, o.repo.rivals(p.id)), kin: kin(p), item: productProps({ ...o.user, lang: c.lang ?? o.user.lang }, p, o.repo.history(p.id), { worth: worthReader(products, kin)(p), rivals: o.repo.rivals(p.id), changes: o.repo.changes(20, p.id), days: (rival) => o.repo.rivalHistory(rival, 60) }, o.repo.variants(p.id), storedMarket(db()), { sales: o.repo.sales(from), read: o.repo.salesRead(from) }) };
  }),
  planPage: mine((o) => { const shops = o.repo.shops(); return { chosen: o.user.plan ?? null, use: { goods: o.repo.goodsCount(), shops: shops.length, key: shops.some((s) => s.key_cipher !== null) } }; }),
  pickPlan: mine((o, _, id: string): Outcome => { if (!calm(o)) return fail("error.busy"); if (!isPlan(id)) return fail("error.save"); o.repo.setPlan(id); return OK; }),
  costsPage: mine((o) => ({ shops: o.repo.shops().length, asks: missingCosts(o.repo.products()) })),
  statsPage: mine((o): Stats | null => {
    if (o.repo.shops().length === 0) return null;
    const now = new Date();
    const from = statsFrom(now);
    return statistics({ user: o.user, products: o.repo.products(), history: historyOnce(o.repo), changes: o.repo.changes(100, undefined, true), sales: o.repo.sales(from), read: o.repo.salesRead(from) }, now);
  }),
  /** Tezkor qidiruv ro'yxati: faqat nom va raqam. Do'koni yo'q odamga null. */
  lookup: mine((o): { goods: Found[]; views: SavedView[] } | null => (o.repo.shops().length === 0 ? null : { goods: foundOf(o.repo.products()), views: o.repo.views() })),
  /** Tahlil savollari ro'yxati. Do'koni yo'q odamga null: unda namuna ko'rsatiladi. */
  questions: mine((o, c): { briefs: Brief[]; views: SavedView[] } | null => (o.repo.shops().length === 0 ? null : { briefs: briefs(analysisOf(o, c, {})), views: o.repo.views() })),
  analysis: mine((o, c, id: string, params: Record<string, string>): Result | null => {
    const given = Params.safeParse(params);
    return o.repo.shops().length === 0 || !isModule(id) || !given.success ? null : run(id, analysisOf(o, c, given.data));
  }),
  saveView: mine((o, _, name: string, path: string): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const title = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    if (!title || typeof path !== "string" || path.length > 500 || !VIEW_PATH.test(path)) return fail("error.save");
    return o.repo.saveView(title, path) ? OK : fail("an.view.full");
  }),
  dropView: mine((o, _, id: number) => (!calm(o) ? fail("error.busy") : isId(id) && o.repo.dropView(id) ? OK : fail("error.save"))),
  alertsPage: mine((o) => ({ alerts: o.repo.shops().length === 0 ? null : o.repo.alerts() })),
  devices: mine((o) => devices(db(), o.user.id)),
  costsFile: mine((o, c) => {
    const products = o.repo.products();
    return { name: `narxla-${tashkentDay()}.csv`, text: exportCsv(c.lang ?? o.user.lang, board(o.user, products, () => []).items, products) };
  }),

  rivalsFile: mine((o, c) => ({ name: `narxla-raqobatchilar-${tashkentDay()}.csv`, text: exportRivals(c.lang ?? o.user.lang, o.repo.products(), o.repo.rivals()) })),

  // Tugmalar
  setLang: mine((o, _, lang: Lang) => {
    if (isLang(lang)) o.repo.updateSettings({ lang });
    return true;
  }),
  connectShop: mine(async (o, _, sent: Sent): Promise<Outcome> => {
    // Kalit faqat doimiy akkauntda saqlanadi: brauzer tozalansa, egasi uni o'chira olmay qolmasin.
    if (o.user.guest) return fail("connect.login");
    const key = (sent.fields.key ?? "").trim();
    if (!key) return fail("connect.empty");
    if (sent.fields.agree !== "on") return fail("connect.agree.need");
    if (key.length > 4_096 || /[^\x21-\x7E]/.test(key)) return fail("connect.bad_key");
    if (!allow(`connect:${o.user.id}`, 5)) return fail("connect.rate_limited");
    let shops;
    try {
      shops = await createUzumReader(key, { maxAttempts: 2 }).shops();
    } catch (e) {
      return fail(`connect.${e instanceof UzumError ? e.kind : "unavailable"}`);
    }
    if (shops.length === 0) return fail("connect.noshops");
    // Shu kalit bilan ulangan do'kon qaytadan boshlanmaydi: o'qilayotgani oxirigacha boradi, Uzumga ikki barobar so'rov ketmaydi.
    const known = new Map(o.repo.shops().filter((s) => s.marketplace === "uzum" && s.key_cipher !== null).map((s) => [s.external_id, s]));
    const same = (s: Shop | undefined): s is Shop => { try { return s !== undefined && s.status !== "bad_key" && unseal(s.key_cipher!, keyContext(o.user.id, s.external_id)) === key; } catch { return false; } };
    const ids = shops.flatMap((s) => {
      const old = known.get(s.id);
      if (!same(old)) return [o.repo.saveShop(s.id, s.name.slice(0, 200), seal(key, keyContext(o.user.id, s.id)))];
      return old.status === "ok" ? [] : [old.id];
    });
    after(() => readFirst(db(), o.user.id, ids));
    return OK;
  }),
  unplugShop: mine((o, _, id: number) => (isId(id) && o.repo.removeShop(id) ? OK : fail("error.save"))),
  saveSettings: mine((o, _, values: SettingsPatch): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const parsed = Settings.safeParse(values);
    if (!parsed.success) return fail("error.save");
    o.repo.updateSettings(parsed.data);
    settle(o);
    return OK;
  }),
  /** `all`: tannarx tovarning hamma turiga yoziladi. */
  saveItem: mine((o, _, id: number, values: ItemValues, all: boolean): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const parsed = ItemPatch.safeParse(values);
    if (!isId(id) || !parsed.success) return fail("error.save");
    const { cost, link, ...rest } = parsed.data;
    const page = link === undefined ? undefined : readLink(link);
    if (page === null || (page && !o.repo.product(id)?.by_hand)) return fail("hand.badlink");
    if (rest.category_id != null && !category(rest.category_id)) return fail("error.save");
    if (!o.repo.describeProduct(id, { ...rest, ...(page && { page: page.product }) })) return fail("error.save");
    if (cost !== undefined) for (const x of all === true ? o.repo.variants(id).map((v) => v.id) : [id]) if (!o.repo.setCost(x, cost, "hand")) return fail("error.save");
    settle(o);
    return OK;
  }),
  addGood: mine((o, _, values: GoodValues): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const parsed = Good.safeParse(values);
    if (!parsed.success) return fail("error.save");
    const { market, title, price, cost, category_id, commission, delivery, rivals, link } = parsed.data;
    const page = market === "uzum" && link ? readLink(link) : null;
    if (market === "uzum" && link && !page) return fail("hand.badlink");
    const rates = category_id === null ? null : category(category_id);
    // Uzumda toifa topilmasa ham tovar yoziladi: bozordagi narxi baribir qidiriladi, toifa keyin so'raladi.
    if (category_id !== null && !rates) return fail("error.save");
    if (market !== "uzum" && commission === null) return fail("hand.need");
    const shops = o.repo.shops();
    const shop = shops.find((s) => s.marketplace === market && s.key_cipher === null);
    if (!shop && shops.length >= MAX_SHOPS) return fail("table.full");
    const shopId = shop?.id ?? o.repo.addTableShop({ marketplace: market, name: translator(o.user.lang)(`market.${market}`), commission: null, delivery: null });
    const [id] = importTable(db(), o.user.id, shopId, [{ title: title.replace(/\s+/g, " "), variant: null, code: null, price, cost, stock: null, sold: null, commission: rates && market === "uzum" ? null : commission, delivery }]);
    if (id === undefined) return fail("error.save");
    if (market === "uzum" && rates) o.repo.describeProduct(id, { category_id });
    if (page) o.repo.describeProduct(id, { page: page.product });
    for (const r of rivals) o.repo.addRival(id, { external_product: null, external_sku: null, url: null, title: r.name || translator(o.user.lang)("rival.name"), seller: r.name || null, price: r.price, in_stock: true, source: "hand" });
    settle(o);
    return { ok: true, id };
  }),
  setPrice: mine((o, _, id: number, price: number): Outcome => {
    if (!calm(o)) return fail("error.busy");
    if (!isId(id) || !money.safeParse(price).success || !movePrice(db(), o.user.id, id, price)) return fail("error.save");
    settle(o);
    return OK;
  }),
  dropGood: mine((o, _, id: number) => (!calm(o) ? fail("error.busy") : isId(id) && o.repo.dropProduct(id) ? OK : fail("error.save"))),
  /** Yozganlarini Telegramga o'tkazish havolasining belgisi. Kirgan odamga kerak emas. */
  keepLink: mine((o) => (o.user.guest && allow(`saqlash:${o.user.id}`, 6) ? createKeepLink(db(), o.user.id) : null)),
  addRival: mine((o, _, productId: number, link: string, price: number): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const product = isId(productId) ? o.repo.product(productId) : undefined;
    const text = typeof link === "string" ? link.trim().slice(0, 600) : "";
    if (!product || !money.safeParse(price).success) return fail("error.save");
    const found = text ? rivalLink(text) : null;
    if (text && !found) return fail("rival.badlink");
    if (found?.product != null && product.marketplace === "uzum" && found.product === product.external_product) return fail("rival.own");
    const id = o.repo.addRival(productId, {
      external_product: found?.product ?? null, external_sku: found?.sku ?? null, url: found?.url ?? null,
      title: found?.name || translator(o.user.lang)("rival.name"), seller: null, price, in_stock: true, source: "hand",
    });
    return id === null ? fail("rival.full") : OK;
  }),
  /** Do'kondan topilgan taklifni raqobatchi qilib qo'shadi. Narx va manzil bazadan olinadi, brauzerdan emas. */
  watchOffer: mine((o, _, productId: number, offerId: number): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const offer = isId(productId) && isId(offerId) ? offerAtId(offerId) : null;
    if (!offer) return fail("error.save");
    const id = o.repo.addRival(productId, { external_product: offer.product, external_sku: offer.sku, url: offer.url, title: offer.title.slice(0, 200), seller: offer.seller ?? offer.shop, price: offer.price, in_stock: offer.inStock, source: "market" });
    return id === null ? fail("rival.full") : OK;
  }),
  updateRival: mine((o, _, id: number, price: number): Outcome => {
    if (!calm(o)) return fail("error.busy");
    return isId(id) && money.safeParse(price).success && recordRival(db(), o.user.id, id, { price, in_stock: true, source: "hand" }) ? OK : fail("error.save");
  }),
  removeRival: mine((o, _, id: number) => (!calm(o) ? fail("error.busy") : isId(id) && o.repo.removeRival(id) ? OK : fail("error.save"))),
  trustRival: mine((o, _, id: number) => (!calm(o) ? fail("error.busy") : isId(id) && o.repo.trustRival(id) ? OK : fail("error.save"))),
  saveRule: mine((o, _, id: number, rule: (typeof RULES)[number]) => (!calm(o) ? fail("error.busy") : isId(id) && RULES.includes(rule) && o.repo.setRule(id, rule) ? OK : fail("error.save"))),
  newDevice: mine((o) => (allow(`device:${o.user.id}`, 5) ? createDevice(db(), o.user.id) : null)),
  dropDevice: mine((o, _, id: number) => (isId(id) && removeDevice(db(), o.user.id, id) ? OK : fail("error.save"))),
  importCosts: mine((o, _, sent: Sent): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const file = fileOf(sent);
    if (!file || file.length === 0 || file.length > 900_000) return fail("shop.costs.bad");
    const rows = readCosts(fileRows(file) ?? []);
    if (!rows) return fail("shop.costs.bad");
    const known = new Map(o.repo.products().map((p) => [p.id, p.cost]));
    let count = 0;
    const skipped = [...rows.skipped];
    db().transaction(() => {
      for (const { id, cost } of rows.costs) {
        if (!known.has(id)) skipped.push(id);
        else if (known.get(id) !== cost && o.repo.setCost(id, cost, "file")) count++;
      }
    })();
    settle(o);
    return { ok: true, count, skipped: skipped.slice(0, 10) };
  }),
  importRivals: mine((o, _, sent: Sent): Outcome => {
    if (!calm(o)) return fail("error.busy");
    const file = fileOf(sent);
    const read = file && file.length > 0 && file.length <= MAX_FILE ? readRivals(fileRows(file) ?? []) : null;
    if (!read) return fail("rcsv.bad");
    const { count, skipped } = importRivalRows(db(), o.user, read.rows);
    return { ok: true, count, skipped: [...read.skipped, ...skipped].sort((a, b) => a - b).slice(0, 10) };
  }),
  /** Jadvaldan ko'rinadigan parcha. Fayl saqlanmaydi: saqlashda brauzer uni qayta yuboradi. */
  async lookTable(c: Caller, sent: Sent): Promise<TableLook> {
    const o = who(c.token);
    if (!(o ? allow(`table:${o.user.id}`, 60) : allowVisitor(c, "jadval", 20))) return { error: "error.busy" };
    const table = tableFrom(sent);
    if (!table) return { error: "table.bad" };
    const map = mapFrom(sent, table);
    const { items, skipped } = tableItems(table, map);
    const cut = (r: string[]) => r.slice(0, 100).map((v) => v.slice(0, 60));
    return { table: { head: cut(table.head), sample: table.rows.slice(0, 3).map(cut), map, count: items.length, skipped: skipped.slice(0, 5), skippedCount: skipped.length } };
  },
  saveTable: mine((o, _, sent: Sent): Outcome => {
    if (!allow(`table:${o.user.id}`, 60)) return fail("error.busy");
    const f = sent.fields;
    const terms = Terms.safeParse({ market: f.market ?? "", name: f.name ?? "", commission: f.commission ?? "", delivery: f.delivery ?? "" });
    if (!terms.success) return fail("table.terms");
    if (terms.data.commission > 9_000) return fail("table.toomuch");
    const table = tableFrom(sent);
    if (!table) return fail("table.bad");
    const { items } = tableItems(table, mapFrom(sent, table));
    if (items.length === 0) return fail("table.empty");
    const { market, name, commission, delivery } = terms.data;
    const old = Number(f.shop || 0);
    if (old > 0 ? !o.repo.setTerms(old, { commission, delivery }) : o.repo.shops().length >= MAX_SHOPS) return fail(old > 0 ? "error.save" : "table.full");
    const id = old > 0 ? old : o.repo.addTableShop({ marketplace: market, name: name || translator(o.user.lang)(`market.${market}`), commission, delivery });
    importTable(db(), o.user.id, id, items, { replace: f.replace === "on" });
    return OK;
  }),
  markSeen: mine((o) => {
    o.repo.markSeen();
    return true;
  }),
  deleteAccount: mine((o) => o.repo.removeEverything()),
};
export type Back = typeof back;
