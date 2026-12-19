import { SHOPS } from "@/collect/shops";
import type { Rival } from "@/db/repo";
import { shopName } from "@/sources/registry";

const known = (url: string | null) => {
  if (!url || !URL.canParse(url)) return null;
  const host = new URL(url).hostname.replace(/^www\./, "");
  const shop = SHOPS.find((s) => s.hosts.includes(host));
  return shop ? shopName(shop.id) : null;
};
/** Raqobatchi qaysi do'kon. Nomi yozilmagan ikki raqobatchi bitta do'kon deb olinmaydi. */
export function rivalShop(r: Pick<Rival, "id" | "url" | "seller" | "title">): { key: string; name: string } {
  const name = known(r.url) ?? r.seller;
  return name ? { key: name.toLowerCase(), name } : { key: r.url ?? `#${r.id}`, name: r.title };
}
