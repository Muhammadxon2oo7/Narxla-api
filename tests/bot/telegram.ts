import type { Bot } from "grammy";
import type { InlineKeyboardButton, InlineKeyboardMarkup, Update } from "grammy/types";
import { createBot, receive, type Setup } from "@/bot";
import { openDb, type Db } from "@/db";

type Payload = Record<string, unknown> & { text?: string; reply_markup?: InlineKeyboardMarkup };
export interface Shown { id: number; chat: number; text: string; buttons: InlineKeyboardButton[][]; edits: number }

/** Soxta Telegram: tarmoqqa chiqmaydi. Suhbat oynasini odam ko'rgandek saqlaydi: xabar, tahrir, tugma. */
export function telegram(setup: Setup = {}, appUrl = "https://narxla.example", db: Db = openDb(":memory:")) {
  const calls: { method: string; payload: Payload }[] = [];
  const shown: Shown[] = [];
  const log: string[] = [];
  const state = { refuse: null as null | { code: number; text: string; retry?: number; times?: number }, n: 100 };
  const clean = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\u00A0/g, " ");
  const draw = (who: string, m: Shown) =>
    log.push([`${who}:`, ...m.text.split("\n").map((l) => `  ${l}`.trimEnd()), ...m.buttons.map((r) => `  ${r.map((b) => `[${b.text}${b.style ? " *" : ""}]`).join(" ")}`)].join("\n"));
  const answer = async (method: string, payload: Payload) => {
    calls.push({ method, payload });
    const r = state.refuse;
    if (r) {
      if (r.times !== undefined && --r.times <= 0) state.refuse = null;
      return { ok: false, error_code: r.code, description: r.text, ...(r.retry !== undefined && { parameters: { retry_after: r.retry } }) };
    }
    const chat = { id: Number(payload.chat_id), type: "private" };
    if (method === "sendMessage") {
      const m: Shown = { id: ++state.n, chat: chat.id, text: clean(payload.text!), buttons: payload.reply_markup?.inline_keyboard ?? [], edits: 0 };
      shown.push(m);
      draw("Narxla", m);
      return { ok: true, result: { message_id: m.id, date: 0, chat } };
    }
    const target = shown.find((m) => m.id === payload.message_id);
    if (method === "editMessageText" && target) {
      const next = clean(payload.text!);
      const buttons = payload.reply_markup?.inline_keyboard ?? [];
      if (next === target.text && JSON.stringify(buttons) === JSON.stringify(target.buttons)) return { ok: false, error_code: 400, description: "Bad Request: message is not modified" };
      Object.assign(target, { text: next, buttons, edits: target.edits + 1 });
      draw("Narxla (shu xabar yangilandi)", target);
    }
    if (method === "editMessageText" && !target) return { ok: false, error_code: 400, description: "Bad Request: message to edit not found" };
    if (method === "editMessageReplyMarkup" && target) {
      target.buttons = payload.reply_markup?.inline_keyboard ?? [];
      draw("Narxla (tugma yangilandi)", target);
    }
    if (method === "answerCallbackQuery" && payload.text) log.push(`(bildirish: ${clean(payload.text)})`);
    if (method === "deleteMessage") log.push("(odamning xabari o'chirildi)");
    return { ok: true, result: true };
  };
  /** Tarmoq o'rnida turadi, shuning uchun botning "sekinroq" javobini kutish qatlami ham sinaladi. */
  const fetch = async (url: unknown, init?: { body?: unknown }) => Response.json(await answer(String(url).split("/").at(-1)!, JSON.parse(String(init?.body ?? "{}")) as Payload));
  const bot: Bot = createBot("1:sinov", db, appUrl, {
    botInfo: { id: 1, is_bot: true, first_name: "Narxla", username: "sinov_bot", can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: true, can_connect_to_business: false, has_main_web_app: false } as never,
    client: { fetch: fetch as never },
  }, setup);

  const person = (id = 5, language_code = "uz") => {
    const from = { id, is_bot: false, first_name: "Aziz", language_code };
    const chat = { id, type: "private" as const, first_name: "Aziz" };
    const push = (u: object) => receive(bot, { update_id: ++state.n, ...u } as Update);
    const message = (extra: object, more: object = {}) => push({ message: { message_id: ++state.n, date: 0, chat, from, ...extra }, ...more });
    return {
      send: (text: string, more?: object) => {
        log.push(`Odam: ${text}`);
        return message({ text, ...(text.startsWith("/") && { entities: [{ type: "bot_command", offset: 0, length: text.split(" ")[0]!.length }] }) }, more);
      },
      sendOther: (extra: object, name = "[yozuvsiz xabar]") => { log.push(`Odam: ${name}`); return message(extra); },
      press: (data: string, message_id = shown.findLast((m) => m.chat === id)?.id ?? 1) => push({ callback_query: { id: String(state.n), from, chat_instance: "1", data, message: { message_id, date: 0, chat, reply_markup: { inline_keyboard: shown.find((m) => m.id === message_id)?.buttons ?? [] } } } }),
      /** Ekrandagi tugmani yozuvi bo'yicha bosadi, eng yangi xabardan boshlab. */
      async tap(label: string) {
        const m = shown.findLast((x) => x.buttons.flat().some((b) => b.text.replace(/\u00A0/g, " ") === label));
        const b = m?.buttons.flat().find((x) => x.text.replace(/\u00A0/g, " ") === label);
        if (!m || !b || !("callback_data" in b)) throw new Error(`tugma yo'q: ${label}\n${log.slice(-4).join("\n\n")}`);
        log.push(`Odam bosdi: ${label}`);
        await this.press(b.callback_data!, m.id);
      },
      async ask(query: string) {
        log.push(`Odam boshqa suhbatda: @sinov_bot ${query}`);
        await push({ inline_query: { id: String(state.n), from, query, offset: "" } });
        const p = calls.at(-1)!.payload as unknown as { results: { title: string; description: string; input_message_content: { message_text: string } }[]; button?: { text: string } };
        log.push(["Ro'yxat:", ...p.results.map((r) => `  ${clean(r.title)} | ${clean(r.description)}`), ...(p.button ? [`  [${p.button.text}]`] : [])].join("\n"));
        return p;
      },
    };
  };
  return { bot, db, calls, shown, log, state, person, texts: () => shown.map((m) => m.text) };
}
