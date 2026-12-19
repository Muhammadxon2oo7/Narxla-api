import type { Db } from "@/db";
import type { Alert, User } from "@/db/repo";
import { translator } from "@/i18n";
import { bold, esc, type Button, type Reply } from "./flow";

type Waiting = Alert & Pick<User, "lang" | "digest" | "quiet_from" | "quiet_to"> & { telegram_id: number };
const HOUR = 3_600_000;
/** Toshkent vaqti UTC+5, yozgi vaqt yo'q. */
const hourOf = (now: Date) => (now.getUTCHours() + 5) % 24;
export const isQuiet = (now: Date, from: number, to: number) => {
  const h = hourOf(now);
  return from === to ? false : from < to ? h >= from && h < to : h >= from || h < to;
};
/** Kunlik ro'yxat soat 9 da, tinch soat undan keyin tugasa, o'sha paytda. */
export const digestDue = (now: Date, quietFrom: number, quietTo: number): Date | null => {
  let hour = 9;
  while (hour < 23 && isQuiet(new Date(Date.UTC(2026, 0, 1, hour - 5 + 24)), quietFrom, quietTo)) hour++;
  const day = new Date(now.getTime() + 5 * HOUR).toISOString().slice(0, 10);
  const due = new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+05:00`);
  return now >= due ? due : null;
};

export interface Outgoing {
  telegramId: number;
  ids: number[];
  reply: Reply;
  silent: boolean;
}
/** Tinch soatda faqat zarar haqida, ovozsiz. Qolgani ertalabgacha kutadi. 26 soatdan eski xabar yuborilmaydi. */
export function outgoing(db: Db, now = new Date()): Outgoing[] {
  db.prepare("UPDATE alerts SET sent_at = ? WHERE sent_at IS NULL AND created_at < ?").run(now.toISOString(), new Date(now.getTime() - 26 * HOUR).toISOString());
  const list = db
    .prepare(
      `SELECT a.*, p.title, p.variant, u.telegram_id, u.lang, u.digest, u.quiet_from, u.quiet_to FROM alerts a JOIN users u ON u.id = a.user_id LEFT JOIN products p ON p.id = a.product_id
       WHERE a.sent_at IS NULL AND coalesce(p.muted, 0) = 0 AND u.notify = 1 AND u.telegram_id IS NOT NULL ORDER BY a.user_id, a.id`,
    )
    .all() as Waiting[];
  const byUser = new Map<number, Waiting[]>();
  for (const a of list) byUser.set(a.telegram_id, [...(byUser.get(a.telegram_id) ?? []), a]);
  return [...byUser].flatMap(([telegramId, waiting]): Outgoing[] => {
    const { lang, digest, quiet_from, quiet_to } = waiting[0]!;
    const quiet = isQuiet(now, quiet_from, quiet_to);
    const due = digest ? digestDue(now, quiet_from, quiet_to) : null;
    const all = digest ? waiting.filter((a) => due && a.created_at < due.toISOString()) : waiting.filter((a) => !quiet || a.kind === "loss");
    if (all.length === 0 || (digest && quiet)) return [];
    // Ko'p tovar birdan o'zgarsa, o'nlab xabar emas, bitta ro'yxat.
    if (digest ? all.length > 1 : all.length > 3) return [{ telegramId, ids: all.map((a) => a.id), silent: quiet, reply: listOf(lang, all) }];
    return all.map((a) => ({ telegramId, ids: [a.id], silent: quiet, reply: oneOf(lang, a) }));
  });
}

const varsOf = (lang: User["lang"], a: Waiting) => {
  const sum = (n: number | null) => (n === null ? "" : translator(lang).som(Math.abs(n)));
  return { title: a.title ?? "", price: sum(a.price), floor: sum(a.floor), profit: sum(a.profit), lowest: sum(a.lowest) };
};
function listOf(lang: User["lang"], all: Waiting[]): Reply {
  const t = translator(lang);
  const shown = all.slice(0, 10).map((a) => esc(t(`alerts.${a.kind}`, varsOf(lang, a))));
  const more = all.length - shown.length;
  return { text: [bold(t("bot.alerts.many", { n: all.length })), ...shown, ...(more > 0 ? [esc(t("bot.alerts.more", { n: more }))] : [])].join("\n"), buttons: [[{ text: t("bot.open"), page: "/tg" }]] };
}
function oneOf(lang: User["lang"], a: Waiting): Reply {
  const t = translator(lang);
  const vars = varsOf(lang, a);
  const buttons: Button[][] = [[{ text: t(a.product_id ? "bot.more" : "bot.open"), page: a.product_id ? `/tg?to=/dokon/${a.product_id}` : "/tg" }]];
  if (a.floor && a.kind !== "old_price") buttons[0]!.push({ text: t("bot.copy"), copy: String(a.floor) });
  if (a.product_id) buttons.push([{ text: t("bot.mute"), data: `q:${a.product_id}` }]);
  return { text: `${bold(t(`alerts.${a.kind}`, vars))}\n${esc(t(`alerts.${a.kind}.text`, vars))}`, buttons };
}

export function markSent(db: Db, ids: number[], now = new Date()) {
  const set = db.prepare("UPDATE alerts SET sent_at = ? WHERE id = ?");
  db.transaction(() => ids.forEach((id) => set.run(now.toISOString(), id)))();
}
