import { SHOPS } from "@/collect/shops";
import type { Rival } from "@/db/repo";
import { shopName } from "@/sources/registry";

const hostOf = (url: string | null) => (url && URL.canParse(url) ? new URL(url).hostname.replace(/^(?:www|m)\./, "") : null);
/** Bu saytlarda bitta manzil ichida ko'p sotuvchi bor: har sahifa alohida raqobatchi. */
const MANY = /(?:^|\.)(?:uzum\.uz|wildberries\.\w+|ozon\.\w+|olx\.uz|birbir\.uz|instagram\.com|facebook\.com|tiktok\.com|youtube\.com|t\.me|telegram\.me|yandex\.\w+)$/;
const known = (host: string | null) => {
  if (host !== null && MANY.test(host)) return null;
  const shop = SHOPS.find((s) => host !== null && s.hosts.includes(host));
  return shop ? shopName(shop.id) : null;
};
/** Raqobatchi qaysi do'kon. Nomi yozilmagan ikki raqobatchi bitta do'kon deb olinmaydi. */
export function rivalShop(r: Pick<Rival, "id" | "url" | "seller" | "title">): { key: string; name: string } {
  const host = hostOf(r.url);
  const name = known(host) ?? r.seller;
  return name ? { key: name.toLowerCase(), name } : host && !MANY.test(host) ? { key: host, name: host } : { key: r.url ?? `#${r.id}`, name: r.title };
}
