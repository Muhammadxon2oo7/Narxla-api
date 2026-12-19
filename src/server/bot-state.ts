import type { Bot } from "grammy";

interface BotState {
  now: "off" | "starting" | "polling" | "webhook" | "down";
  /** Telegram oxirgi marta javob bergan payt. */
  seen: number;
  bot?: Bot;
  secret?: string;
}
/** Ishga tushirish kodi va sahifalar alohida yig'iladi, shuning uchun holat bitta umumiy joyda turadi. */
const holder = globalThis as typeof globalThis & { __narxlaBot?: BotState };
export const botState: BotState = (holder.__narxlaBot ??= { now: "off", seen: 0 });

export const botHealth = (now = Date.now()) => (botState.now === "polling" && now - botState.seen > 120_000 ? "down" : botState.now);
