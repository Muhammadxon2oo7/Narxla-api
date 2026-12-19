import type { MessageKey } from "@/i18n/uz";

/**
 * Manbalar va huquqiy holat reestri. Yig'uvchi ham, "Manbalar" sahifasi ham shu ro'yxatdan o'qiydi:
 * ro'yxatda yashil bo'lmagan manbaga so'rov yuborilmaydi.
 *
 * green   shartlari o'qilgan, taqiq topilmagan yoki ochiq litsenziya bor
 * yellow  shart noaniq yoki o'qib bo'lmadi: egasi qaror qilguncha o'chiq
 * red     taqiq bor, sayt to'sgan yoki yopilgan: kod yozilmaydi, sozlama bilan ham yoqilmaydi
 */
export type Light = "green" | "yellow" | "red";
export type Group = "shops" | "seller" | "open" | "rules";
export type Via = "map" | "api" | "open" | "law" | "hand" | "page";
export type Every = "day" | "hour" | "visit" | "month" | "act" | "you";

export interface Source {
  id: string;
  name: string | MessageKey;
  group: Group;
  light: Light;
  /** Kodda ulangan. Yashil, lekin ulanmagan manba ham bo'lishi mumkin. */
  wired: boolean;
  /** Sariq, lekin egasi o'qib chiqib yoqishga qaror qilgan. Ekranda ham shunday yoziladi. */
  approved?: true;
  via: Via | null;
  every: Every | null;
  /** Nima beradi va nega shu rangda. */
  gives: MessageKey;
  why: MessageKey;
  /** Shartlar yoki hujjat manzili. */
  terms: string | null;
  checked: string;
}

const ON = "2026-12-19";
const shop = (id: string, name: string, why: MessageKey, terms: string | null, extra: Partial<Source> = {}): Source => ({ id, name, group: "shops", light: "green", wired: true, via: "map", every: "day", gives: "so.gives.shop", why, terms, checked: ON, ...extra });
const no = (id: string, name: string, light: "yellow" | "red", why: MessageKey, terms: string | null): Source => shop(id, name, why, terms, { light, wired: false, via: null, every: null });

export const SOURCES: readonly Source[] = [
  shop("asaxiy", "Asaxiy", "so.why.clear", "https://asaxiy.uz/ru/page/rules"),
  shop("olcha", "Olcha", "so.why.content", "https://olcha.uz/ru/page/public-offer"),
  shop("mediapark", "MediaPark", "so.why.content", "https://mediapark.uz/public-offer"),
  shop("alifshop", "Alif Shop", "so.why.content", "https://alifshop.uz/ru/terms/actual"),
  shop("openshop", "OpenShop", "so.why.clear", "https://openshop.uz/page/public-offer?lang=ru"),
  shop("brandstore", "Brandstore", "so.why.content", "https://brandstore.uz/rules"),
  shop("idea", "Idea", "so.why.nomap", "https://idea.uz/page/6-oferta", { wired: false, via: null, every: null }),
  // 2026-12-19: egasi yoqishga qaror qildi. Sayt xaritasi va undagi tovar sahifalari ochiq, qidiruv va ichki manzillar yopiq: ular so'ralmaydi.
  { ...no("uzum", "Uzum Market", "yellow", "so.why.uzum", "https://legal.uzum.uz/user-agreement.html"), wired: true, approved: true, via: "map", every: "day", gives: "so.gives.uzum" },
  ...([["radius", "Radius", "https://radius.uz/robots.txt"], ["gopharm", "GoPharm", "https://gopharm.uz/robots.txt"], ["creditasia", "CreditAsia", "https://castore.uz/robots.txt"]] as const).map(([id, name, terms]): Source => ({ ...no(id, name, "yellow", "so.why.owner", terms), wired: true, approved: true, via: "map", every: "day" })),
  { ...no("maxcom", "Maxcom", "yellow", "so.why.maxcom", "https://maxcom.uz/robots.txt"), wired: true, approved: true, via: "map", every: "day" },
  no("texnomart", "Texnomart", "yellow", "so.why.texnomart", "https://texnomart.uz/ru/page/publicnaia-oferta/"),
  no("glotr", "Glotr", "red", "so.why.glotr", "https://glotr.uz/page/polzovatelskoe-soglashenie-2/"),
  no("olx", "OLX", "red", "so.why.olx", "https://www.olx.uz/"),
  no("wildberries", "Wildberries", "red", "so.why.wb", "https://www.wildberries.ru/"),
  no("texnopark", "Texnopark", "red", "so.why.texnopark", "https://texnopark.uz/robots.txt"),
  no("yandex", "Yandex Market", "red", "so.why.yandex", "https://www.spot.uz/ru/2026/11/05/yandex-market-close/"),

  { id: "uzum-api", name: "so.uzumapi", group: "seller", light: "green", wired: true, via: "api", every: "hour", gives: "so.gives.uzumapi", why: "so.why.uzumapi", terms: "https://seller.uzum.uz/", checked: ON },
  { id: "extension", name: "mnb.ext", group: "seller", light: "green", wired: true, via: "page", every: "visit", gives: "so.gives.rival", why: "so.why.ext", terms: null, checked: ON },
  { id: "hand", name: "so.hand", group: "seller", light: "green", wired: true, via: "hand", every: "you", gives: "so.gives.hand", why: "so.why.hand", terms: null, checked: ON },

  { id: "cbu", name: "so.cbu", group: "open", light: "green", wired: true, via: "open", every: "day", gives: "so.gives.cbu", why: "so.why.cbu", terms: "https://cbu.uz/ru/arkhiv-kursov-valyut/veb-masteram/", checked: ON },
  { id: "siat", name: "so.siat", group: "open", light: "green", wired: true, via: "open", every: "month", gives: "so.gives.siat", why: "so.why.siat", terms: "https://siat.stat.uz/data/4585/", checked: ON },
  { id: "narxstat", name: "narx.stat.uz", group: "open", light: "yellow", wired: false, via: null, every: null, gives: "so.gives.food", why: "so.why.narxstat", terms: "https://narx.stat.uz/robots.txt", checked: ON },
  { id: "narxtahlil", name: "narxtahlil.uz", group: "open", light: "red", wired: false, via: null, every: null, gives: "so.gives.food", why: "so.why.narxtahlil", terms: "https://narxtahlil.uz/terms-of-use/", checked: ON },

  { id: "fees", name: "so.fees", group: "rules", light: "green", wired: true, via: "law", every: "act", gives: "so.gives.fees", why: "so.why.fees", terms: "https://seller.uzum.uz/manual/3.tariffs/", checked: ON },
  { id: "tax", name: "so.tax", group: "rules", light: "green", wired: true, via: "law", every: "act", gives: "so.gives.tax", why: "so.why.law", terms: "https://lex.uz/docs/4674902", checked: ON },
  { id: "customs", name: "so.customs", group: "rules", light: "green", wired: true, via: "law", every: "act", gives: "so.gives.customs", why: "so.why.law", terms: "https://lex.uz/docs/3802366", checked: ON },
  { id: "discount", name: "so.discount", group: "rules", light: "green", wired: true, via: "law", every: "act", gives: "so.gives.discount", why: "so.why.law", terms: "https://lex.uz/docs/-243235", checked: ON },
];

const list = (v: string | undefined) => new Set((v ?? "").split(",").map((x) => x.trim()).filter(Boolean));
/**
 * Yig'uvchi shu do'konga so'rov yuborishi mumkinmi.
 * Sariq manba faqat egasi qaror qilsa yoqiladi (reestrda yoki SOURCES_ON da), qizili hech qachon. SOURCES_OFF istalganini o'chiradi.
 */
export function enabled(id: string, env: Record<string, string | undefined> = process.env): boolean {
  const s = SOURCES.find((x) => x.id === id);
  if (!s?.wired || s.light === "red" || list(env.SOURCES_OFF).has(id)) return false;
  return s.light === "green" || s.approved === true || list(env.SOURCES_ON).has(id);
}
export const shopName = (id: string): string => SOURCES.find((s) => s.id === id)?.name ?? id;
/** Manbaning ekrandagi nomi: ayrimlari atoqli ot, ayrimlari tarjima qilinadi. */
export function sourceLabel(t: (key: MessageKey) => string, id: string): string {
  const name = shopName(id);
  return /^(?:so|mnb)\./.test(name) ? t(name as MessageKey) : name;
}
