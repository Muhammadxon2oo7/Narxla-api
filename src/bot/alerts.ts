import type { Db } from "@/db";
import type { Alert, Lang } from "@/db/repo";
import { translator } from "@/i18n";
import { esc, type Reply } from "./flow";

type Waiting = Alert & { telegram_id: number; lang: Lang };
const DAY = 86_400_000;
/** Toshkentda 23:00 dan 08:00 gacha. */
export const isNight = (now: Date) => {
  const h = (now.getUTCHours() + 5) % 24;
  return h >= 23 || h < 8;
};

export interface Outgoing {
  telegramId: number;
  ids: number[];
  reply: Reply;
  silent: boolean;
}
/** Kechasi faqat zarar haqida, ovozsiz. Qolganlari ertalabgacha kutadi. Bir kundan eski xabar yuborilmaydi. */
export function outgoing(db: Db, now = new Date()): Outgoing[] {
  db.prepare("UPDATE alerts SET sent_at = ? WHERE sent_at IS NULL AND created_at < ?").run(now.toISOString(), new Date(now.getTime() - DAY).toISOString());
  const night = isNight(now);
  const list = db
    .prepare(
      `SELECT a.*, p.title, p.variant, u.telegram_id, u.lang FROM alerts a JOIN users u ON u.id = a.user_id LEFT JOIN products p ON p.id = a.product_id
       WHERE a.sent_at IS NULL AND u.notify = 1 AND u.telegram_id IS NOT NULL ${night ? "AND a.kind = 'loss'" : ""} ORDER BY a.user_id, a.id LIMIT 500`,
    )
    .all() as Waiting[];
  const byUser = new Map<number, Waiting[]>();
  for (const a of list) byUser.set(a.telegram_id, [...(byUser.get(a.telegram_id) ?? []), a]);
  return [...byUser].flatMap(([telegramId, all]) => {
    const t = translator(all[0]!.lang);
    const title = (a: Waiting) => t(`alerts.${a.kind}`, varsOf(a));
    const varsOf = (a: Waiting) => {
      const sum = (n: number | null) => (n === null ? "" : t.som(Math.abs(n)));
      return { title: a.title ?? "", price: sum(a.price), floor: sum(a.floor), profit: sum(a.profit), lowest: sum(a.lowest) };
    };
    // Ko'p tovar birdan o'zgarsa, o'nlab xabar emas, bitta ro'yxat.
    if (all.length > 3) {
      const text = [`<b>${esc(t("bot.alerts.many", { n: all.length }))}</b>`, ...all.slice(0, 10).map((a) => esc(title(a)))].join("\n");
      return [{ telegramId, ids: all.map((a) => a.id), silent: night, reply: { text, buttons: [[{ text: t("bot.open"), page: "/tg" }]] } }];
    }
    return all.map((a) => ({
      telegramId, ids: [a.id], silent: night,
      reply: { text: `<b>${esc(title(a))}</b>\n${esc(t(`alerts.${a.kind}.text`, varsOf(a)))}`, buttons: [[{ text: t("bot.open"), page: a.product_id ? `/tg?to=/dokon/${a.product_id}` : "/tg" }]] },
    }));
  });
}
export function markSent(db: Db, ids: number[], now = new Date()) {
  const set = db.prepare("UPDATE alerts SET sent_at = ? WHERE id = ?");
  db.transaction(() => ids.forEach((id) => set.run(now.toISOString(), id)))();
}
