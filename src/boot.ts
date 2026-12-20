import { marketDb } from "@/collect/store";
import { DEMO_GOODS } from "@/demo/urls";
import { warmDemo } from "@/server/kin";
import { warmShelf } from "@/server/ready";
import { createBot, sendAlerts, UPDATES } from "@/bot";
import { db } from "@/db";
import { dropOldGuests } from "@/db/repo";
import { checkSecrets } from "@/server/crypto";
import { botState } from "@/server/bot-state";
import { errorKind, log } from "@/server/log";
import { titlesOf, trade } from "@/server/offers";
import { nameGoods } from "@/names";
import { apiUrl, appUrl } from "@/server/url";
import { connecting, dueShops, readShop } from "@/sync/shop";
import { refreshMarket } from "@/market";
import { refreshRates } from "@/market/cbu";
import { pollService } from "@/watch/service";
import { installUzumGuard } from "@/uzum/guard";

const MINUTE = 60_000;
const holder = globalThis as typeof globalThis & { __narxlaBoot?: true };
const OWNERS = (process.env.OWNER_IDS ?? "").split(",").map(Number).filter((n) => Number.isSafeInteger(n) && n > 0);

/** Bitta jarayon: sayt, bot va davriy ishlar. Ikkinchi nusxa ishga tushirilmaydi (SQLite va long polling shuni talab qiladi). */
export function boot() {
  if (holder.__narxlaBoot) return;
  holder.__narxlaBoot = true;
  installUzumGuard();
  try {
    checkSecrets();
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }

  const token = process.env.BOT === "0" ? "" : (process.env.BOT_TOKEN ?? "");
  const secret = process.env.WEBHOOK_SECRET ?? "";
  const webhook = secret !== "" && apiUrl().startsWith("https:");
  if (secret && !/^[\w-]{24,256}$/.test(secret)) {
    console.error("WEBHOOK_SECRET kamida 24 belgi bo'lsin: faqat harf, raqam, _ va -");
    process.exit(1);
  }
  const bot = token ? createBot(token, db(), appUrl(), {}, { owners: OWNERS, paused: process.env.MAINTENANCE === "1", mode: webhook ? "webhook" : "polling" }) : null;
  let busy = false;
  let serviceAfter = 0;
  // Bosh sahifadagi qidiruv va namuna do'kon javobi oldindan tayyorlanadi: ishga tushgandan keyingi birinchi odam ham kutmaydi.
  const warm = async () => {
    try {
      warmShelf(marketDb());
      await warmDemo(DEMO_GOODS);
    } catch (e) {
      log("job_failed", { job: "warm", kind: errorKind(e) });
    }
  };
  const tick = async () => {
    void warm();
    if (busy) return;
    busy = true;
    try {
      // Navbat uzun bo'lsa, oxiridagi do'kon kutguncha o'zi o'qilib bo'lishi mumkin: soat ichida o'qilgani qayta so'ralmaydi.
      for (const { id, user_id } of dueShops(db())) {
        if (connecting()) break;
        await readShop(db(), user_id, id, new Date(Date.now() - 50 * MINUTE));
      }
      const { SELLERPRO_KEY: key, SELLERPRO_FIELD: field } = process.env;
      if (key && field && Date.now() > serviceAfter) {
        // Kalit yoki chegara muammosida bir soat kutamiz: xabarlar navbati bundan to'xtab qolmasin.
        await pollService(db(), { key, field }).catch(() => { serviceAfter = Date.now() + 60 * MINUTE; });
      }
      await nameGoods(db(), titlesOf(db()));
      trade(db(), undefined, undefined, true);
      if (bot) await sendAlerts(bot, db(), appUrl());
      if (process.env.MARKET !== "0") {
        await refreshMarket(db());
        await refreshRates(db());
      }
      dropOldGuests(db());
      const old = new Date(Date.now() - 30 * 24 * 60 * MINUTE).toISOString();
      db().prepare("DELETE FROM chats WHERE updated_at < ?").run(old);
      db().prepare("DELETE FROM updates WHERE at < ?").run(old);
    } catch (e) {
      log("job_failed", { job: "tick", kind: errorKind(e) });
    } finally {
      busy = false;
    }
  };
  setInterval(tick, MINUTE).unref();
  void tick();

  if (!bot) return;
  botState.now = "starting";
  // Telegram javob bergan oxirgi payt: sog'liq tekshiruvi shundan bilinadi.
  bot.api.config.use(async (prev, method, payload, signal) => {
    const r = await prev(method, payload, signal);
    if (r.ok) botState.seen = Date.now();
    return r;
  });
  const listen = async () => {
    try {
      if (webhook) {
        await bot.init();
        await bot.api.setWebhook(`${apiUrl()}/api/bot`, { secret_token: secret, allowed_updates: UPDATES, max_connections: 20 });
        Object.assign(botState, { bot, secret, now: "webhook" });
        log("bot_started");
      } else await bot.start({ allowed_updates: UPDATES, onStart: () => { botState.now = "polling"; log("bot_started"); } });
    } catch (e) {
      botState.now = "down";
      log("job_failed", { job: "bot", kind: errorKind(e) });
      setTimeout(listen, 30_000).unref();
    }
  };
  void listen();
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void (webhook ? undefined : bot.stop()));
}
