import type { Db } from "@/db";
import { ownerRepo, type Shop, type User } from "@/db/repo";
import { momentName, translator } from "@/i18n";
import { board, groupCounts, grouped } from "@/server/board";
import { advices } from "@/server/watch";
import { bold, esc, type Reply } from "./flow";

/** Do'kon holati: nechta tovar, nechtasi zararda, ma'lumot qachonniki. Uzum javob bermayotgan bo'lsa, shu ham aytiladi. */
export function shop(db: Db, u: User): Reply {
  const t = translator(u.lang);
  const repo = ownerRepo(db, u.id);
  const shops = repo.shops();
  if (shops.length === 0) {
    return {
      text: `${bold(t("bot.shop.none"))}\n${esc(t("bot.shop.none.text"))}\n\n${esc(t("shop.readonly"))}`,
      buttons: [[{ text: t("bot.shop.connect"), page: "/tg?to=/dokon/ulash" }], [{ text: t("bot.shop.demo"), page: "/namuna" }], [{ text: t("bot.shop.link"), data: "k" }]],
    };
  }
  const products = repo.products();
  const about = (s: Shop) => {
    const mine = products.filter((p) => p.shop_id === s.id);
    const groups = grouped(board(u, mine, () => []));
    const counts = groupCounts(groups);
    const trouble = s.status === "ok" || s.status === "new" ? null : t(`shop.status.${s.status}`);
    return [
      bold(s.name),
      groups.length > 0 && esc(t("bot.shop.count", { n: groups.length, loss: counts.loss, attention: counts.attention })),
      counts.unknown > 0 && esc(t("bot.shop.unknown", { n: counts.unknown })),
      esc(s.synced_at ? t("shop.updated", { when: momentName(u.lang, s.synced_at) }) : t("bot.shop.reading")),
      trouble && esc(trouble),
    ].filter((x) => typeof x === "string").join("\n");
  };
  const todo = [...advices(repo, u, products).values()].filter((x) => ["move", "below_floor", "ask", "far"].includes(x.advice.kind)).length;
  const more = todo > 0 ? `\n\n${esc(t("bot.shop.todo", { n: todo }))}` : "";
  return { text: shops.slice(0, 5).map(about).join("\n\n") + more, buttons: [[{ text: t("bot.adv.title"), data: "t" }], [{ text: t("bot.shop.open"), page: "/tg" }], [{ text: t("bot.shop.link"), data: "k" }]] };
}

/** Faqat bot egasi uchun: sonlar, shaxsiy ma'lumotsiz. */
export function health(db: Db, u: User, mode: string): Reply {
  const t = translator(u.lang);
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  const last = (db.prepare("SELECT max(synced_at) at FROM shops").get() as { at: string | null }).at;
  return {
    text: [
      bold(t("bot.owner", { hours: Math.floor(process.uptime() / 3_600), mode })),
      esc(t("bot.owner.people", { n: count("SELECT count(*) n FROM users WHERE telegram_id IS NOT NULL"), week: count("SELECT count(*) n FROM chats WHERE updated_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days')") })),
      esc(t("bot.owner.shops", { n: count("SELECT count(*) n FROM shops"), bad: count("SELECT count(*) n FROM shops WHERE status NOT IN ('ok', 'new')") })),
      esc(t("bot.owner.waiting", { n: count("SELECT count(*) n FROM alerts WHERE sent_at IS NULL") })),
      esc(t("bot.owner.last", { when: last ? momentName(u.lang, last) : t("bot.owner.never") })),
    ].join("\n"),
  };
}
