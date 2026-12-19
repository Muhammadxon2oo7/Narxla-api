import { createBot, describe, sendAlerts } from "@/bot";
import { db } from "@/db";
import { ownerRepo } from "@/db/repo";
import { checkSecrets } from "@/server/crypto";
import { errorKind, log } from "@/server/log";
import { appUrl } from "@/server/url";
import { dueShops, syncShop } from "@/sync/shop";
import { installUzumGuard } from "@/uzum/guard";

const MINUTE = 60_000;
const holder = globalThis as typeof globalThis & { __narxlaBoot?: true };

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
  const bot = token ? createBot(token, db(), appUrl()) : null;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      for (const { id, user_id } of dueShops(db())) {
        // Navbat kutguncha do'kon uzilgan bo'lishi mumkin: o'chirilgan kalit bilan so'rov ketmasin.
        const shop = ownerRepo(db(), user_id).shop(id);
        if (shop) await syncShop(db(), shop);
      }
      if (bot) await sendAlerts(bot, db(), appUrl());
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
  void describe(bot, appUrl()).catch((e: unknown) => log("job_failed", { job: "describe", kind: errorKind(e) }));
  const listen = () =>
    bot.start({ allowed_updates: ["message", "callback_query"], onStart: () => log("bot_started") }).catch((e: unknown) => {
      log("job_failed", { job: "bot", kind: errorKind(e) });
      setTimeout(listen, 30_000).unref();
    });
  void listen();
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void bot.stop());
}
