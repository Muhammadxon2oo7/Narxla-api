import { Bot, GrammyError, InlineKeyboard, type Context } from "grammy";
import type { InlineKeyboardButton } from "grammy/types";
import type { Db } from "@/db";
import { ownerRepo, userByTelegram, type User } from "@/db/repo";
import { isLang, translator } from "@/i18n";
import { allow } from "@/server/limit";
import { errorKind, log } from "@/server/log";
import { createLoginLink } from "@/server/session";
import { markSent, outgoing } from "./alerts";
import { looksLikeKey } from "./amount";
import { help, onButton, onText, pickLang, shop, start, START, type Reply, type State, type Turn } from "./flow";

const read = (db: Db, chat: number): State => {
  const row = db.prepare("SELECT state FROM chats WHERE chat_id = ?").get(chat) as { state: string } | undefined;
  return row ? (JSON.parse(row.state) as State) : START;
};
const write = (db: Db, chat: number, state: State) =>
  void db.prepare("INSERT INTO chats (chat_id, state, updated_at) VALUES (?, ?, ?) ON CONFLICT (chat_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at").run(chat, JSON.stringify(state), new Date().toISOString());

/** Mini App faqat https'da ochiladi. Mahalliy sinovda oddiy havola ham ishlamaydi, shuning uchun tugma tushib qoladi. */
export function keyboard(reply: Reply, appUrl: string): InlineKeyboard | undefined {
  const made = (reply.buttons ?? [])
    .map((row) =>
      row.flatMap((x): InlineKeyboardButton[] => {
        if ("data" in x) return [InlineKeyboard.text(x.text, x.data)];
        return appUrl.startsWith("https:") ? [InlineKeyboard.webApp(x.text, appUrl + x.page)] : [];
      }),
    )
    .filter((row) => row.length > 0);
  return made.length > 0 ? InlineKeyboard.from(made) : undefined;
}

export function createBot(token: string, db: Db, appUrl: string, options: ConstructorParameters<typeof Bot>[1] = {}): Bot {
  const bot = new Bot(token, options);
  const say = (ctx: Context, r: Reply) => ctx.reply(r.text, { parse_mode: "HTML", reply_markup: keyboard(r, appUrl), link_preview_options: { is_disabled: true } });
  const who = (ctx: Context): User => userByTelegram(db, ctx.from!.id, ctx.from!.language_code === "ru" ? "ru" : "uz", ctx.from!.first_name);
  const take = async (ctx: Context, turn: Turn) => {
    write(db, ctx.chat!.id, turn.state);
    for (const r of turn.replies) await say(ctx, r);
  };

  bot.catch(async ({ ctx, error }) => {
    log("bot_error", { kind: errorKind(error) });
    if (error instanceof GrammyError) return;
    await ctx.reply(translator(ctx.from ? who(ctx).lang : "uz")("bot.error")).catch(() => undefined);
  });
  // Faqat shaxsiy suhbat: guruhda tannarx boshqalarga ko'rinib qolmasin.
  const pm = bot.chatType("private");
  pm.use(async (ctx, next) => {
    if (allow(`bot:${ctx.from.id}`, 40)) await next();
  });
  // Kalit tekshiruvi hammasidan oldin turadi: buyruq ichida yozilsa ham ushlanadi.
  pm.on(["message:text", "message:caption"], async (ctx, next) => {
    if (!(ctx.message.text ?? ctx.message.caption ?? "").split(/\s+/).some(looksLikeKey)) return next();
    const gone = await ctx.deleteMessage().then(() => true, () => false);
    const t = translator(who(ctx).lang);
    await ctx.reply(t(gone ? "bot.key" : "bot.key.left"));
  });
  pm.command(["start", "hisob", "calc"], async (ctx) => {
    const u = who(ctx);
    await take(ctx, ctx.match && ctx.message.text.startsWith("/start") === false ? onText(START, ctx.match.slice(0, 300), u) : start(u));
  });
  pm.command("dokon", (ctx) => say(ctx, shop(who(ctx))));
  pm.command("til", (ctx) => say(ctx, pickLang(who(ctx))));
  pm.command(["yordam", "help"], (ctx) => say(ctx, help(who(ctx))));
  pm.on("message:text", (ctx) => take(ctx, onText(read(db, ctx.chat.id), ctx.message.text.slice(0, 300), who(ctx))));
  pm.on("message", (ctx) => say(ctx, help(who(ctx))));
  pm.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    await ctx.answerCallbackQuery().catch(() => undefined);
    let u = who(ctx);
    if (data.startsWith("l:")) {
      const lang = data.slice(2);
      if (!isLang(lang)) return;
      ownerRepo(db, u.id).updateSettings({ lang });
      u = { ...u, lang };
      return take(ctx, start(u));
    }
    if (data === "k") {
      await ctx.reply(`${translator(u.lang)("bot.link")}\n${appUrl}/kirish#${createLoginLink(db, u.id)}`, { link_preview_options: { is_disabled: true } });
      return;
    }
    return take(ctx, onButton(read(db, ctx.chat.id), data, u));
  });
  return bot;
}

export async function describe(bot: Bot, appUrl: string) {
  for (const [lang, code] of [["uz", undefined], ["ru", "ru"]] as const) {
    const t = translator(lang);
    const more = code ? { language_code: code } : {};
    await bot.api.setMyCommands((["hisob", "dokon", "til", "yordam"] as const).map((c) => ({ command: c, description: t(`bot.cmd.${c}`) })), more);
    await bot.api.setMyShortDescription(t("bot.about").slice(0, 120), more);
    await bot.api.setMyDescription(t("bot.about"), more);
  }
  if (appUrl.startsWith("https:")) await bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: translator("uz")("bot.shop.open"), web_app: { url: `${appUrl}/tg` } } });
}

export async function sendAlerts(bot: Bot, db: Db, appUrl: string, now = new Date()) {
  for (const o of outgoing(db, now)) {
    try {
      await bot.api.sendMessage(o.telegramId, o.reply.text, { parse_mode: "HTML", reply_markup: keyboard(o.reply, appUrl), disable_notification: o.silent });
      markSent(db, o.ids, now);
    } catch (e) {
      if (e instanceof GrammyError && e.error_code === 403) {
        // Botni to'xtatib qo'ygan odamga qayta-qayta yozmaymiz.
        db.prepare("UPDATE users SET notify = 0 WHERE telegram_id = ?").run(o.telegramId);
      } else if (e instanceof GrammyError && e.error_code === 400) markSent(db, o.ids, now);
      else throw e;
    }
  }
}
