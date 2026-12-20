import type { Db } from "@/db";
import { ownerRepo, type Product, type Shop, type User } from "@/db/repo";
import { momentName, translator, type Translator } from "@/i18n";
import { factorLine } from "@/i18n/factor";
import { board, groupCounts, grouped } from "@/server/board";
import { groupOf } from "@/server/good";
import { kinBrief, kinReader, type KinReader } from "@/server/kin";
import { advices } from "@/server/watch";
import { bold, esc, type Reply } from "./flow";

/** Uzumdagi o'xshashlaridan orqada qolgan tovarlar, ko'p sotiladigani tepada. Solishtiradigani bo'lmasa null. */
export function behind(t: Translator, products: Product[], kin: KinReader): string | null {
  const goods = [...Map.groupBy(products.filter((p) => p.active === 1), groupOf).values()];
  const list = goods.flatMap((g) => { const k = kinBrief(kin(g[0]!)); return k?.factor ? [{ title: g[0]!.title, sold: g.reduce((s, p) => s + (p.sold30 ?? 0), 0), factor: k.factor }] : []; }).sort((a, b) => b.sold - a.sold);
  if (list.length === 0) return null;
  const short = (s: string) => (s.length > 60 ? `${s.slice(0, 60).replace(/[\s,.;:-]+\S*$/, "")}\u2026` : s);
  return [bold(t("bot.behind", { n: list.length })), ...list.slice(0, 3).map((x) => `${esc(short(x.title))}\n${esc(factorLine(t, x.factor))}.`)].join("\n\n");
}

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
  // Do'konlar ko'p va hammasi o'qilayotgan bo'lsa, vaqt oxirida bir marta yoziladi: eng eskisi.
  const calm = shops.length > 1 && shops.every((s) => s.status === "ok" && s.synced_at);
  const oldest = calm ? `\n\n${esc(t("shop.updated", { when: momentName(u.lang, shops.map((s) => s.synced_at!).sort()[0]!) }))}` : "";
  const about = (s: Shop) => {
    const mine = products.filter((p) => p.shop_id === s.id);
    const groups = grouped(board(u, mine, () => []));
    const counts = groupCounts(groups);
    const trouble = s.status === "ok" || s.status === "new" ? null : t(`shop.status.${s.status}`);
    return [
      bold(s.name),
      // Birorta tannarx bo'lmasa, "0 tasi zararda" yolg'on tinchlantiradi: foyda umuman hisoblanmagan.
      groups.length > 0 && esc(counts.unknown === groups.length ? t("bot.shop.sold", { n: groups.length, sold: mine.reduce((x, p) => x + (p.sold30 ?? 0), 0) }) : t("bot.shop.count", { n: groups.length, loss: counts.loss, attention: counts.attention })),
      counts.unknown > 0 && counts.unknown < groups.length && esc(t("bot.shop.unknown", { n: counts.unknown })),
      groups.length === 0 && s.synced_at && esc(t("bot.shop.off")),
      (!calm || !s.synced_at) && esc(s.synced_at ? t("shop.updated", { when: momentName(u.lang, s.synced_at) }) : t("bot.shop.reading")),
      trouble && esc(trouble),
    ].filter((x) => typeof x === "string").join("\n");
  };
  const kin = kinReader(products);
  const todo = [...advices(repo, u, products, new Date(), kin).values()].filter((x) => ["move", "fair", "below_floor", "ask", "far"].includes(x.advice.kind)).length;
  const more = todo > 0 ? `\n\n${esc(t("bot.shop.todo", { n: todo }))}` : "";
  const weak = behind(t, products, kin);
  return { text: shops.slice(0, 10).map(about).join("\n\n") + (weak ? `\n\n${weak}` : "") + more + oldest, buttons: [...(weak ? [[{ text: t("nav.market"), page: "/tg?to=/dokon/bozor" }]] : []), [{ text: t("bot.adv.title"), data: "t" }], [{ text: t("bot.shop.open"), page: "/tg" }], [{ text: t("bot.shop.link"), data: "k" }]] };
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
      esc(t("bot.owner.plans", { n: count("SELECT count(*) n FROM users WHERE plan IS NOT NULL"), paid: count("SELECT count(*) n FROM users WHERE plan IS NOT NULL AND plan <> 'free'") })),
      esc(t("bot.owner.waiting", { n: count("SELECT count(*) n FROM alerts WHERE sent_at IS NULL") })),
      esc(t("bot.owner.last", { when: last ? momentName(u.lang, last) : t("bot.owner.never") })),
    ].join("\n"),
  };
}
