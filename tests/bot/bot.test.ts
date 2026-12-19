import { GrammyError, type Bot } from "grammy";
import type { Update } from "grammy/types";
import { beforeEach, describe, expect, it } from "vitest";
import { isNight, outgoing } from "@/bot/alerts";
import { createBot, sendAlerts } from "@/bot";
import { openDb, type Db } from "@/db";
import { ownerRepo, userByTelegram } from "@/db/repo";

/** Soxta Telegram: tarmoqqa chiqmaydi, faqat nima yuborilganini yozib boradi. */
let db: Db;
let bot: Bot;
let calls: { method: string; payload: Record<string, unknown> }[];
let refuse: number | null;
let n = 0;

beforeEach(() => {
  db = openDb(":memory:");
  calls = [];
  refuse = null;
  bot = createBot("1:sinov", db, "https://narxla.example", {
    botInfo: { id: 1, is_bot: true, first_name: "Narxla", username: "sinov_bot", can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false, can_connect_to_business: false, has_main_web_app: false } as never,
  });
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Record<string, unknown> });
    if (refuse) return { ok: false, error_code: refuse, description: "rad" } as never;
    return { ok: true, result: method === "sendMessage" ? { message_id: ++n, date: 0, chat: { id: 5, type: "private" } } : true } as never;
  });
});
const from = (id = 5, lang = "uz") => ({ id, is_bot: false, first_name: "x", language_code: lang });
const text = (body: string, id = 5, chat: object = { id, type: "private", first_name: "x" }, lang = "uz"): Update =>
  ({ update_id: ++n, message: { message_id: n, date: 0, chat, from: from(id, lang), text: body, ...(body.startsWith("/") && { entities: [{ type: "bot_command", offset: 0, length: body.split(" ")[0]!.length }] }) } }) as Update;
const press = (data: string, id = 5): Update => ({ update_id: ++n, callback_query: { id: String(n), from: from(id), chat_instance: "1", data, message: { message_id: 1, date: 0, chat: { id, type: "private", first_name: "x" } } } }) as Update;
const said = () => calls.filter((c) => c.method === "sendMessage").map((c) => String(c.payload.text).replace(/<[^>]+>|\u00A0/g, (m) => (m === "\u00A0" ? " " : "")));

describe("bot", () => {
  it("/start dan natijagacha uch xabar", async () => {
    for (const x of [text("/start"), press("c:14546"), text("50 ming")]) await bot.handleUpdate(x);
    expect(said()).toHaveLength(3);
    expect(said()[2]).toContain("Kamida 82 300");
  });
  it("/calc termos 58 000 bir yo'la ishlaydi, har qadam 200 ms dan tez", async () => {
    await bot.handleUpdate(text("/calc termos"));
    const started = performance.now();
    await bot.handleUpdate(text("/calc termos 58 000"));
    expect(performance.now() - started).toBeLessThan(200);
    expect(JSON.stringify(calls.at(-1)!.payload.reply_markup)).toMatch(/r:\d+:58000/);
  });
  it("chatga yozilgan kalit o'chiriladi va hech qayerda saqlanmaydi", async () => {
    const key = "q1w2e3r4t5y6u7i8o9p0a1s2d3f4g5h6";
    for (const form of [key, `/start ${key}`, `mana kalit ${key}`]) {
      calls.length = 0;
      await bot.handleUpdate(text(form));
      expect(calls[0]!.method).toBe("deleteMessage");
      expect(said().join()).toContain("Kalitni chatga yozmang");
      expect(JSON.stringify(calls)).not.toContain(key);
    }
    expect(Buffer.from(db.serialize()).includes(key)).toBe(false);
  });
  it("rasm ostiga yozilgan kalit ham o'chiriladi, juda uzun buyruq botni to'xtatmaydi", async () => {
    const photo = text("x") as unknown as { message: Record<string, unknown> };
    delete photo.message.text;
    photo.message.photo = [{ file_id: "a", file_unique_id: "a", width: 1, height: 1 }];
    photo.message.caption = "q1w2e3r4t5y6u7i8o9p0a1s2d3f4g5h6";
    await bot.handleUpdate(photo as unknown as Update);
    expect(calls[0]!.method).toBe("deleteMessage");
    const started = performance.now();
    await bot.handleUpdate(text(`/hisob termos 1${" ".repeat(4_000)}!!!!!!!!!!!!`));
    expect(performance.now() - started).toBeLessThan(500);
  });
  it("guruhda jim turadi", async () => {
    await bot.handleUpdate(text("/start", 5, { id: -100, type: "supergroup", title: "g" }));
    expect(calls).toEqual([]);
  });
  it("til Telegram'dan olinadi, almashtirilsa eslab qolinadi", async () => {
    await bot.handleUpdate(text("/start", 7, undefined, "ru"));
    expect(said()[0]).toContain("Какой товар");
    await bot.handleUpdate(press("l:uzc", 7));
    expect(ownerRepo(db, userByTelegram(db, 7).id).user()!.lang).toBe("uzc");
    expect(said().at(-1)).toContain("Қандай товар");
  });
  it("kompyuter havolasi bir martalik belgi bilan", async () => {
    await bot.handleUpdate(press("k"));
    expect(said()[0]).toMatch(/https:\/\/narxla\.example\/kirish#[\w-]{43}$/);
  });
});

describe("ogohlantirishlar", () => {
  const day = new Date("2026-12-19T07:00:00Z"); // Toshkentda 12:00
  const night = new Date("2026-12-19T20:00:00Z"); // 01:00
  const add = (kind: string, count = 1, at = day, telegram = 5) => {
    const user = userByTelegram(db, telegram);
    const shop = db.prepare("INSERT INTO shops (user_id, marketplace, external_id, name, key_cipher, created_at) VALUES (?, 'uzum', 1, 's', 'x', '') ON CONFLICT DO UPDATE SET name = 's' RETURNING id").get(user.id) as { id: number };
    for (let i = 0; i < count; i++) db.prepare("INSERT INTO alerts (user_id, shop_id, kind, price, floor, profit, created_at) VALUES (?, ?, ?, 79000, 82300, -2201, ?)").run(user.id, shop.id, kind, at.toISOString());
  };
  it("bir marta yuboriladi", async () => {
    add("loss");
    await sendAlerts(bot, db, "https://narxla.example", day);
    await sendAlerts(bot, db, "https://narxla.example", day);
    expect(said()).toHaveLength(1);
    expect(said()[0]).toContain("2 201");
  });
  it("kechasi faqat zarar, ovozsiz; qolgani ertalab", async () => {
    expect([isNight(night), isNight(day)]).toEqual([true, false]);
    add("loss", 1, night);
    add("attention", 1, night);
    await sendAlerts(bot, db, "https://narxla.example", night);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.payload.disable_notification).toBe(true);
    await sendAlerts(bot, db, "https://narxla.example", new Date("2026-12-20T03:30:00Z"));
    expect(calls).toHaveLength(2);
  });
  it("ko'p bo'lsa bitta ro'yxat, eskisi umuman yuborilmaydi, o'chirilgan bo'lsa jim", async () => {
    add("loss", 6);
    add("loss", 1, new Date(day.getTime() - 2 * 86_400_000));
    expect(outgoing(db, day)).toHaveLength(1);
    expect(outgoing(db, day)[0]!.ids).toHaveLength(6);
    ownerRepo(db, userByTelegram(db, 5).id).updateSettings({ notify: 0 });
    expect(outgoing(db, day)).toEqual([]);
  });
  it("bot to'xtatilgan bo'lsa, boshqa yozilmaydi; tarmoq xatosida keyin qayta uriniladi", async () => {
    add("loss");
    refuse = 500;
    await expect(sendAlerts(bot, db, "https://narxla.example", day)).rejects.toBeInstanceOf(GrammyError);
    expect(outgoing(db, day)).toHaveLength(1);
    refuse = 403;
    await sendAlerts(bot, db, "https://narxla.example", day);
    expect(outgoing(db, day)).toEqual([]);
  });
});
