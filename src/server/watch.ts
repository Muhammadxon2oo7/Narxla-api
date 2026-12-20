import { advise, advisedPrice, cheapest, isFresh, SHARP, type Advice, type RivalPrice } from "@/core/advice";
import { BP, type Som } from "@/core/money";
import type { Db } from "@/db";
import { ownerRepo, type OwnerRepo, type PriceChange, type PriceDay, type Product, type Rival, type RivalSource, type User } from "@/db/repo";
import { tashkentDay } from "@/tariffs";
import type { Worth } from "@/core/worth";
import { resolveInputs } from "./inputs";
import { kinReader, worthReader, type KinReader } from "./kin";
import { rivalLabel } from "./rival-shop";

export const asPrice = (r: Rival): RivalPrice & { id: number } => ({ id: r.id, price: r.price, prev: r.prev, changed_at: r.changed_at, seen_at: r.seen_at, in_stock: r.in_stock === 1 });

/** Bugungi birinchi o'zgarishdan oldingi narx va bugungi o'zgarishlar soni. `changes` eng yangisi birinchi. */
export function today(p: Pick<Product, "price">, changes: PriceChange[], now: Date) {
  const day = tashkentDay(now);
  const mine = changes.filter((c) => c.day === day);
  return { dayStart: mine.at(-1)?.was ?? p.price, movesToday: mine.length };
}

export function adviceFor(user: User, p: Product, rivals: Rival[], changes: PriceChange[], now = new Date(), market: Worth | null = null): Advice {
  return advise({
    inputs: resolveInputs(p, user).inputs,
    price: p.price,
    ...today(p, changes, now),
    rule: p.rule,
    margin: user.margin,
    rivals: rivals.map(asPrice),
    market,
    now: now.getTime(),
  });
}

/** Ekran uchun raqobatchi: eskirgan-eskirmagani server vaqtida hal qilinadi. */
export interface RivalView extends RivalPrice {
  id: number;
  title: string;
  seller: string | null;
  source: RivalSource;
  url: string | null;
  fresh: boolean;
  /** Narxi kunma-kun, eskisidan yangisiga. */
  days: { day: string; last: Som }[];
}
export const rivalView = (r: Rival, now: number, days: PriceDay[] = []): RivalView => ({ days: days.map(({ day, last }) => ({ day, last })), ...asPrice(r), title: r.title, seller: r.seller === null ? null : rivalLabel(r), source: r.source, url: r.url, fresh: isFresh(r, now) });

/** Tovarning bozordagi o'rni. Faqat yangi ko'rilgan va sotuvda turgan raqobatchilar sanaladi. */
export interface Spot {
  low: Som | null;
  high: Som | null;
  live: number;
  watched: number;
}
export interface Watched extends Spot {
  /** O'xshash tovarlardan chiqqan narx. Yetarli o'xshash topilmasa null. */
  worth: Worth | null;
  advice: Advice;
  rival: Som | null;
}
export function spotOf(rivals: Rival[], now: number): Spot {
  const live = rivals.filter((r) => r.in_stock === 1 && isFresh(r, now)).map((r) => r.price);
  return { low: live.length > 0 ? Math.min(...live) : null, high: live.length > 0 ? Math.max(...live) : null, live: live.length, watched: rivals.length };
}

/** Hamma tovar uchun tavsiya: bitta so'rovda o'qilib, tovar bo'yicha ajratiladi. */
export const advices = (repo: OwnerRepo, user: User, products: Product[], now = new Date(), kin: KinReader = kinReader(products, now)) => adviceMap(user, products, repo.rivals(), repo.changes(10_000), now, kin);
export function adviceMap(user: User, products: Product[], allRivals: Rival[], allChanges: PriceChange[], now = new Date(), kin: KinReader = () => null): Map<number, Watched> {
  const group = <T extends { product_id: number }>(list: T[]) => Map.groupBy(list, (x) => x.product_id);
  const rivals = group(allRivals);
  const changes = group(allChanges);
  const worthAt = worthReader(products, kin);
  return new Map(
    products.map((p) => {
      const worth = worthAt(p);
      const mine = rivals.get(p.id) ?? [];
      const spot = spotOf(mine, now.getTime());
      return [p.id, { ...spot, worth, advice: adviceFor(user, p, mine, changes.get(p.id) ?? [], now, worth), rival: spot.low }];
    }),
  );
}

export interface Seen {
  price: Som;
  in_stock: boolean;
  source: RivalSource;
  title?: string;
  seller?: string | null;
}
/**
 * Raqobatchi narxini yozadi va kerak bo'lsa xabar qoldiradi.
 * Xabar faqat narx tushib, shu raqobatchi sizdan arzon bo'lib qolganda chiqadi: mayda tebranish bezovta qilmaydi.
 */
export function recordRival(db: Db, userId: number, rivalId: number, seen: Seen, now = new Date()): boolean {
  const repo = ownerRepo(db, userId, () => now.toISOString());
  const before = repo.rival(rivalId);
  if (!before) return false;
  const changed = repo.seeRival(rivalId, seen);
  const product = repo.product(before.product_id);
  // Egasi o'zi yozgan narxning natijasi ekranda turibdi.
  if (!changed || !product || product.muted || !seen.in_stock || seen.source === "hand") return true;
  const rivals = repo.rivals(product.id);
  const lowest = cheapest(rivals.map(asPrice), now.getTime());
  const user = repo.user()!;
  // Har kuni ozdan tushgan narx ham sezilsin: oxirgi xabardan beri bo'lgan eng baland narxga solishtiriladi.
  const day = tashkentDay(now);
  const told = db.prepare("SELECT max(created_at) at FROM alerts WHERE user_id = ? AND product_id = ? AND kind IN ('rival', 'rival_floor', 'rival_sharp')").get(userId, product.id) as { at: string | null };
  const since = told.at === null ? "" : tashkentDay(new Date(told.at));
  // Bir kunlik ortiqcha nol keyingi tushishlarga o'lchov bo'lib qolmasin: haddan baland narx olinmaydi.
  const sane = (price: Som) => price * BP <= changed.was * (BP + SHARP);
  const was = Math.max(changed.was, ...repo.rivalHistory(rivalId).filter((d) => d.day >= since && d.day <= day).map((d) => (d.day < day ? d.last : since === day ? 0 : d.high)).filter(sane));
  const fell = seen.price < changed.was && (was - seen.price) * BP >= was * user.step;
  if (!fell || lowest?.id !== rivalId || seen.price >= product.price) return true;
  const products = repo.products();
  const advice = adviceFor(user, product, rivals, repo.changes(20, product.id), now, worthReader(products, kinReader(products, now))(product));
  const kind = advice.kind === "ask" ? "rival_sharp" : advice.kind === "below_floor" ? "rival_floor" : "rival";
  db.prepare(
    "INSERT INTO alerts (user_id, shop_id, product_id, kind, price, floor, profit, was, rival, advice, created_at) VALUES (@user, @shop, @product, @kind, @price, @floor, @profit, @was, @rival, @advice, @at)",
  ).run({
    user: userId, shop: product.shop_id, product: product.id, kind, price: product.price, was, rival: seen.price,
    floor: advice.kind === "below_floor" ? advice.price : null, profit: advice.kind === "move" ? advice.profit : null, advice: advisedPrice(advice), at: now.toISOString(),
  });
  return true;
}

export interface RivalLink {
  /** Uzumdagi raqami. null: boshqa market, u holda tovar havolasi bilan taniladi. */
  product: number | null;
  sku: number | null;
  /** Havolaning faqat kerakli qismi: kuzatuv belgilari olib tashlanadi. */
  url: string;
  /** Havoladagi nom, masalan "termos 1 litr". */
  name: string;
}
/** Uzum tovar havolasi: raqam havola oxirida turadi. */
export function readLink(text: string): (RivalLink & { product: number }) | null {
  const raw = text.match(/(?:https?:\/\/)?(?:www\.|m\.)?uzum\.uz\/[^\s<>"']+/i)?.[0];
  if (!raw) return null;
  const href = /^https?:/i.test(raw) ? raw : `https://${raw}`;
  if (!URL.canParse(href)) return null;
  const url = new URL(href);
  if (!/^(?:www\.|m\.)?uzum\.uz$/i.test(url.hostname)) return null;
  const [path, slug = "", id] = url.pathname.match(/^\/(?:[a-z]{2}\/)?product\/(?:([^/]*)-)?(\d{1,12})\/?$/i) ?? [];
  const product = Number(id);
  if (!path || product <= 0) return null;
  const sku = Number(url.searchParams.get("skuId"));
  const known = Number.isSafeInteger(sku) && sku > 0 ? sku : null;
  let name = slug;
  try {
    name = decodeURIComponent(slug);
  } catch { /* buzilgan belgi bo'lsa, borligicha qoladi */ }
  return { product, sku: known, url: `https://uzum.uz${path.replace(/\/$/, "")}${known ? `?skuId=${known}` : ""}`, name: name.replace(/-+/g, " ").trim().slice(0, 120) };
}

const isUzum = (text: string) => /(?:^|[\s/.(])uzum\.uz\//i.test(text);
/** Istalgan marketdagi tovar sahifasi. Faqat https va faqat tovarni taniydigan qismi: kuzatuv belgilari saqlanmaydi. */
export function rivalLink(text: string): RivalLink | null {
  if (isUzum(text)) return readLink(text);
  const raw = text.match(/https:\/\/[^\s<>"']+/i)?.[0];
  if (!raw || !URL.canParse(raw)) return null;
  const { hostname, pathname, username, port, searchParams } = new URL(raw);
  if (!hostname.includes(".") || /^[\d.]+$/.test(hostname) || username || port || pathname.length < 3) return null;
  // Ayrim do'konda tovar raqami so'rov qismida turadi: faqat o'sha qoladi.
  const ids = [...searchParams].filter(([k, v]) => /^(?:id|pid|sku|skuid|item|itemid|offerid|variant|product|product_?id)$/i.test(k) && /^[\w-]{1,40}$/.test(v)).map(([k, v]) => `${k}=${v}`).join("&");
  return { product: null, sku: null, url: `https://${hostname}${pathname}${ids && `?${ids}`}`.slice(0, 600), name: hostname.replace(/^(?:www|m)\./, "") };
}
export const hasLink = (text: string) => isUzum(text) || /https:\/\/\S/i.test(text);
