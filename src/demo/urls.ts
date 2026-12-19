import more from "../../data/demo/qoshimcha-2026-12-19.json";
import prices from "../../data/demo/narxlar-2026-12-19.json";

/** Namuna do'kondagi haqiqiy tovar sahifalari. */
export const DEMO_URLS = [...new Set([...Object.values(prices.goods).flat(), ...more.flatMap((m) => m.offers)].map((o) => o.url))];

const pageId = (offers: { url: string }[]): number | null => offers.map((o) => /uzum\.uz\/ru\/product\/[^?]+-(\d+)(?:\?|$)/.exec(o.url)?.[1]).filter(Boolean).map(Number)[0] ?? null;
/** Namuna tovarining Uzumdagi sahifasi. Shu bo'limdagi o'xshash tovarlar ham haqiqiy: ular shu raqam bo'yicha o'qiladi. */
export const DEMO_PAGES: Record<string, number | null> = Object.fromEntries([...Object.entries(prices.goods).map(([k, l]) => [k, pageId(l)]), ...more.map((m) => [m.title, pageId(m.offers)])]);
