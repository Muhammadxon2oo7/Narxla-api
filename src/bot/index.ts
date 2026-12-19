import { Bot, GrammyError, type Context } from "grammy";
import type { InlineKeyboardMarkup, InlineKeyboardButton, InlineQueryResultArticle, Update } from "grammy/types";
import type { Db } from "@/db";
import { ownerRepo, userByTelegram, type Lang, type User } from "@/db/repo";
import { isLang, translator } from "@/i18n";
import { allow } from "@/server/limit";
import { errorKind, log } from "@/server/log";
import { moveGuest, parcelOf } from "@/server/guest";
import { askCodes, confirmAsk, createLoginLink, dropAsk } from "@/server/session";
import { markSent, outgoing } from "./alerts";
import { looksLikeKey } from "./amount";
import { askErase, eraseConfirmed, help, noticePatch, notices, onButton, onText, pickLang, shared, start, START, type Reply, type State, type Turn } from "./flow";
import { inline } from "./inline";
import { health, shop } from "./shop";
import { readLink } from "@/server/watch";
import { adviceList, markNudged, nudges, onWatchButton, onWatchText } from "./watch";

export interface Setup {
  /** /holat buyrug'i ochiq bo'lgan Telegram raqamlari. */
  owners?: readonly number[];
  /** Yangilanish paytida hammaga bitta javob. */
  paused?: boolean;
  mode?: string;
}
export const UPDATES = ["message", "callback_query", "inline_query"] as const;

const saved = (db: Db, chat: number) => db.prepare("SELECT state FROM chats WHERE chat_id = ?").get(chat) as { state: string } | undefined;
const read = (db: Db, chat: number): State => {
  const row = saved(db, chat);
  return row ? (JSON.parse(row.state) as State) : START;
};
const write = (db: Db, chat: number, state: State) =>
  void db.prepare("INSERT INTO chats (chat_id, state, updated_at) VALUES (?, ?, ?) ON CONFLICT (chat_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at").run(chat, JSON.stringify(state), new Date().toISOString());

/**
 * Tanlangan tugma rangi bilan ajraladi, hozirgi tanlov yozuvda ham aytiladi.
 * Mini App faqat https'da, yuborish tugmasi esa inline rejim yoqilganda ishlaydi: aks holda tugma chiqmaydi.
 */
export function keyboard(reply: Reply, appUrl: string, canSend = true): InlineKeyboardMarkup | undefined {
  const https = appUrl.startsWith("https:");
  const made = (reply.buttons ?? [])
    .map((row) =>
      row.flatMap((x): InlineKeyboardButton[] => {
        const base = { text: x.text, ...(x.on && { style: "primary" as const }) };
        if ("data" in x) return [{ ...base, callback_data: x.data }];
        if ("url" in x) return [{ ...base, url: x.url }];
        if ("copy" in x) return [{ ...base, copy_text: { text: x.copy } }];
        if ("send" in x) return canSend ? [{ ...base, switch_inline_query: x.send }] : [];
        return https ? [{ ...base, web_app: { url: appUrl + x.page } }] : [];
      }),
    )
    .filter((row) => row.length > 0);
  return made.length > 0 ? { inline_keyboard: made } : undefined;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function createBot(token: string, db: Db, appUrl: string, options: ConstructorParameters<typeof Bot>[1] = {}, setup: Setup = {}): Bot {
  const bot = new Bot(token, { ...options, client: { timeoutSeconds: 45, ...options.client } });
  // Telegram "sekinroq" desa, aytilgan vaqtni kutamiz. Uzoq bo'lsa, suhbatni ushlab turmaymiz: ogohlantirish keyingi daqiqada ketadi.
  bot.api.config.use(async (prev, method, payload, signal) => {
    for (let left = 2; ; left--) {
      const r = await prev(method, payload, signal);
      const wait = !r.ok && r.error_code === 429 ? (r.parameters?.retry_after ?? 1) : null;
      if (wait === null || wait > 5 || left === 0) return r;
      await sleep(wait * 1_000);
    }
  });

  const format = (r: Reply) => ({ parse_mode: "HTML" as const, reply_markup: keyboard(r, appUrl, bot.isInited() && bot.botInfo.supports_inline_queries), link_preview_options: { is_disabled: true } });
  const say = (ctx: Context, r: Reply) => ctx.reply(r.text, format(r));
  /** Tugma bosilgan xabar joyida yangilanadi. Uni o'zgartirib bo'lmasa, yangi xabar ketadi. */
  const swap = async (ctx: Context, r: Reply) => {
    try {
      await ctx.editMessageText(r.text, format(r));
    } catch (e) {
      if (!(e instanceof GrammyError) || e.error_code !== 400) throw e;
      if (!e.description.includes("not modified")) await say(ctx, r);
    }
  };
  const langOf = (ctx: Context): Lang => (ctx.from?.language_code === "ru" ? "ru" : "uz");
  const who = (ctx: Context): User => userByTelegram(db, ctx.from!.id, langOf(ctx), ctx.from!.first_name);
  const known = (ctx: Context) => db.prepare("SELECT * FROM users WHERE telegram_id = ?").get(ctx.from!.id) as User | undefined;
  const take = async (ctx: Context, turn: Turn) => {
    write(db, ctx.chat!.id, turn.state);
    if (turn.reply) await (ctx.callbackQuery && !turn.fresh ? swap : say)(ctx, turn.reply);
  };

  bot.catch(async ({ ctx, error }) => {
    log("bot_error", { kind: errorKind(error) });
    if (error instanceof GrammyError || ctx.chat?.type !== "private") return;
    await ctx.reply(translator(langOf(ctx))("bot.error")).catch(() => undefined);
  });

  // Telegram bitta yangilanishni ikki marta yuborishi mumkin.
  bot.use(async (ctx, next) => {
    if (db.prepare("INSERT OR IGNORE INTO updates (id, at) VALUES (?, ?)").run(ctx.update.update_id, new Date().toISOString()).changes > 0) await next();
  });
  if (setup.paused) {
    bot.use(async (ctx) => {
      const text = translator(langOf(ctx))("bot.pause");
      if (ctx.callbackQuery) await ctx.answerCallbackQuery({ text, show_alert: true });
      else if (ctx.inlineQuery) await ctx.answerInlineQuery([], { cache_time: 0 });
      else if (ctx.chat?.type === "private") await ctx.reply(text);
    });
    return bot;
  }

  bot.on("inline_query", async (ctx) => {
    if (!allow(`inline:${ctx.from.id}`, 90)) return;
    const u = known(ctx) ?? { lang: langOf(ctx), tax_regime: "yatt" as const, ads: 500, returns: 500, payout: "biweekly" as const, margin: 2_000 };
    const t = translator(u.lang);
    const query = ctx.inlineQuery.query;
    const found = query.split(/\s+/).some((w) => !w.startsWith("h-") && looksLikeKey(w)) ? [] : inline(query, u);
    const results = found.map((f): InlineQueryResultArticle => ({
      type: "article",
      id: f.id,
      title: f.title,
      description: f.about,
      input_message_content: {
        message_text: f.text,
        parse_mode: "HTML",
        link_preview_options: f.code && appUrl.startsWith("https:") ? { url: `${appUrl}/kalkulyator?h=${f.code}&l=${u.lang}`, prefer_large_media: true, show_above_text: true } : { is_disabled: true },
      },
      reply_markup: { inline_keyboard: [[{ text: t(f.code ? "inline.open" : "bot.own"), url: `https://t.me/${ctx.me.username}?start=${f.code ?? "hisob"}` }]] },
    }));
    await ctx.answerInlineQuery(results, { cache_time: 60, is_personal: true, ...(results.length === 0 && { button: { text: t("inline.start"), start_parameter: "hisob" } }) });
  });

  // Faqat shaxsiy suhbat: guruhda tannarx boshqalarga ko'rinib qolmasin.
  const pm = bot.chatType("private");
  pm.use(async (ctx, next) => {
    if (allow(`bot:${ctx.from.id}`, 60)) await next();
    else if (ctx.callbackQuery) await ctx.answerCallbackQuery().catch(() => undefined);
  });
  // Kalit tekshiruvi hammasidan oldin turadi: buyruq ichida yozilsa ham ushlanadi. Ulashilgan hisob kodi bundan mustasno.
  pm.on(["message:text", "message:caption"], async (ctx, next) => {
    // Saytdan "Telegramga saqlash" yoki "Kirish" bosilganda Telegramning o'zi yuboradigan buyruq: uzun belgi bor, lekin kalit emas.
    if (/^\/start [ka]-[\w-]{20,60}$/.test(ctx.message.text ?? "")) return next();
    const words = (ctx.message.text ?? ctx.message.caption ?? "").split(/\s+/);
    if (!words.some((w) => looksLikeKey(w) && !readLink(w) && !/^h(-[0-9a-z]{1,8}){11}$/.test(w))) return next();
    const gone = await ctx.deleteMessage().then(() => true, () => false);
    const t = translator(who(ctx).lang);
    await ctx.reply(t(gone ? "bot.key" : "bot.key.left"));
  });
  pm.command("start", async (ctx) => {
    const first = !saved(db, ctx.chat.id);
    const u = who(ctx);
    const keep = /^k-([\w-]{20,60})$/.exec(ctx.match)?.[1];
    if (keep) {
      const t = translator(u.lang);
      const parcel = parcelOf(db, keep);
      return void (await say(ctx, parcel ? { text: `${t("bot.keep", { n: parcel.goods })}\n${t("bot.keep.text")}`, buttons: [[{ text: t("bot.keep.yes"), data: `j:${keep}` }], [{ text: t("bot.keep.no"), data: "j:yoq" }]] } : { text: t("bot.keep.gone") }));
    }
    const ask = /^a-([\w-]{20,60})$/.exec(ctx.match)?.[1];
    if (ask) {
      const t = translator(u.lang);
      const codes = askCodes(db, ask);
      return void (await say(ctx, codes ? { text: `<b>${t("bot.enter")}</b>\n${t("bot.enter.text")}`, buttons: [codes.map((n) => ({ text: String(n), data: `f:${n}:${ask}` })), [{ text: t("bot.enter.no"), data: `f:0:${ask}` }]] } : { text: t("bot.enter.gone") }));
    }
    const opened = ctx.match.startsWith("h-") ? shared(ctx.match, u) : null;
    if (opened) return take(ctx, { state: START, reply: opened });
    if (ctx.match === "namuna") return take(ctx, onButton(START, "e", u));
    if (ctx.match === "dokon") return void (await say(ctx, shop(db, u)));
    return take(ctx, start(u, first));
  });
  pm.command(["hisob", "calc"], (ctx) => {
    const u = who(ctx);
    return take(ctx, ctx.match ? onText(START, ctx.match.slice(0, 300), u) : start(u));
  });
  pm.command("dokon", (ctx) => say(ctx, shop(db, who(ctx))));
  pm.command("tavsiya", (ctx) => say(ctx, adviceList(db, who(ctx))));
  pm.command("xabar", (ctx) => say(ctx, notices(who(ctx))));
  pm.command("til", (ctx) => say(ctx, pickLang(who(ctx))));
  pm.command("ochir", (ctx) => say(ctx, askErase(who(ctx))));
  pm.command("holat", (ctx, next) => (setup.owners?.includes(ctx.from.id) ? say(ctx, health(db, who(ctx), setup.mode ?? "polling")) : next()));
  pm.on("message:entities:bot_command", (ctx) => say(ctx, help(who(ctx))));
  pm.on("message:text", (ctx) => {
    const u = who(ctx);
    const state = read(db, ctx.chat.id);
    const known = state.ask === "rival" || state.ask === "newprice" ? START : state;
    return take(ctx, onWatchText(db, u, state, ctx.message.text.slice(0, 1_000)) ?? onText(known, ctx.message.text.slice(0, 300), u));
  });
  pm.on("message", (ctx) => say(ctx, { text: translator(who(ctx).lang)("bot.textonly") }));

  const taps = new Map<number, { key: string; at: number }>();
  pm.on("callback_query:data", async (ctx) => {
    const { data } = ctx.callbackQuery;
    // Shoshilib ikki marta bosilsa, ikkinchisi hisobga olinmaydi.
    const key = `${ctx.callbackQuery.message?.message_id}:${data}`;
    const last = taps.get(ctx.from.id);
    if (taps.size > 10_000) taps.clear();
    taps.set(ctx.from.id, { key, at: Date.now() });
    const u = who(ctx);
    const t = translator(u.lang);
    const repo = ownerRepo(db, u.id);
    const done = (text?: string) => ctx.answerCallbackQuery(text ? { text } : undefined).catch(() => undefined);
    if (last?.key === key && Date.now() - last.at < 700) return void (await done());

    if (data.startsWith("l:")) {
      const lang = data.slice(2);
      if (!isLang(lang)) return void (await done());
      repo.updateSettings({ lang });
      await done(translator(lang)("saved"));
      return take(ctx, start({ ...u, lang }));
    }
    const patch = noticePatch(data);
    if (patch) {
      repo.updateSettings(patch);
      await done(t("saved"));
      return swap(ctx, notices({ ...u, ...patch }));
    }
    const [kind, id] = data.split(":");
    if (kind === "q" || kind === "w") {
      const product = repo.product(Number(id));
      const ok = product && repo.muteProduct(product.id, kind === "q");
      await done(t(ok ? (kind === "q" ? "bot.muted" : "bot.unmuted") : "bot.gone"));
      if (!ok) return;
      // Xabar matni joyida qoladi, faqat shu tugma teskarisiga aylanadi.
      const next = kind === "q" ? { text: t("bot.unmute"), callback_data: `w:${product.id}` } : { text: t("bot.mute"), callback_data: `q:${product.id}` };
      const now = ctx.callbackQuery.message?.reply_markup?.inline_keyboard ?? [];
      const inline_keyboard = now.map((row) => row.map((x) => ("callback_data" in x && x.callback_data === data ? next : x)));
      await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard } }).catch(() => undefined);
      return;
    }
    await done();
    if (kind === "f") {
      const ask = data.split(":")[2] ?? "";
      if (id === "0") dropAsk(db, ask);
      const r = id === "0" ? "no" : confirmAsk(db, ask, Number(id), u.id);
      return swap(ctx, { text: t(r === "ok" ? "bot.enter.ok" : r === "no" ? "bot.enter.refused" : `bot.enter.${r}`) });
    }
    if (kind === "j") {
      if (id === "yoq") return swap(ctx, { text: t("bot.keep.kept") });
      const moved = moveGuest(db, id ?? "", u);
      if (moved !== "ok") return swap(ctx, { text: t(moved === "full" ? "bot.keep.full" : "bot.keep.gone") });
      return swap(ctx, { text: t("bot.keep.done"), buttons: [[{ text: t("bot.shop.open"), page: "/tg" }], [{ text: t("bot.shop.link"), data: "k" }]] });
    }
    if (data === "z") return swap(ctx, { text: t("bot.erase.kept") });
    if (kind === "x") {
      if (!eraseConfirmed(data)) return swap(ctx, askErase(u));
      repo.removeEverything();
      return swap(ctx, { text: t("bot.erase.done") });
    }
    if (data === "k") {
      // Havola har bosishda yangilanadi, oldingisi o'sha zahoti kuchini yo'qotadi.
      return swap(ctx, { text: `${t("bot.link")}\n${appUrl}/kirish#${createLoginLink(db, u.id)}`, buttons: [[{ text: t("bot.link.again"), data: "k" }]] });
    }
    const state = read(db, ctx.chat.id);
    return take(ctx, onWatchButton(db, u, state, data) ?? onButton(state, data, u));
  });
  return bot;
}

/** Webhook yangilanishlarni parallel beradi. Bitta odamning xabarlari kelgan tartibda ishlanadi. */
const lanes = new Map<number, Promise<void>>();
export function receive(bot: Bot, update: Update): Promise<void> {
  const from = (update.message ?? update.callback_query ?? update.inline_query)?.from?.id ?? 0;
  const job = (lanes.get(from) ?? Promise.resolve()).then(() => bot.handleUpdate(update)).catch((e: unknown) => bot.errorHandler(e as never)) as Promise<void>;
  const tail = job.catch(() => undefined).then(() => { if (lanes.get(from) === tail) lanes.delete(from); });
  lanes.set(from, tail);
  return tail;
}

/** Telegram umumiy chegarasi sekundiga 30 xabar, shuning uchun oraliq qo'yamiz. */
export async function sendAlerts(bot: Bot, db: Db, appUrl: string, now = new Date(), pause = 40) {
  const list = [
    ...outgoing(db, now).map((o) => ({ ...o, done: () => markSent(db, o.ids, now) })),
    ...nudges(db, now).map((o) => ({ ...o, silent: true, done: () => markNudged(db, o.userId, now) })),
  ];
  for (const o of list) {
    try {
      await bot.api.sendMessage(o.telegramId, o.reply.text, { parse_mode: "HTML", reply_markup: keyboard(o.reply, appUrl), disable_notification: o.silent, link_preview_options: { is_disabled: true } });
      o.done();
    } catch (e) {
      if (e instanceof GrammyError && e.error_code === 403) {
        // Botni to'xtatib qo'ygan odamga qayta-qayta yozmaymiz.
        db.prepare("UPDATE users SET notify = 0 WHERE telegram_id = ?").run(o.telegramId);
      } else if (e instanceof GrammyError && e.error_code === 400) o.done();
      else throw e;
    }
    await sleep(pause);
  }
}
