import more from "../../data/demo/qoshimcha-2026-12-19.json";
import prices from "../../data/demo/narxlar-2026-12-19.json";

/** Namuna do'kondagi haqiqiy tovar sahifalari. */
export const DEMO_URLS = [...new Set([...Object.values(prices.goods).flat(), ...more.flatMap((m) => m.offers)].map((o) => o.url))];

const pageId = (offers: { url: string }[]): number | null => offers.map((o) => /uzum\.uz\/ru\/product\/[^?]+-(\d+)(?:\?|$)/.exec(o.url)?.[1]).filter(Boolean).map(Number)[0] ?? null;
/** Namuna tovarining Uzumdagi sahifasi. Shu bo'limdagi o'xshash tovarlar ham haqiqiy: ular shu raqam bo'yicha o'qiladi. */
export const DEMO_PAGES: Record<string, number | null> = Object.fromEntries([...Object.entries(prices.goods).map(([k, l]) => [k, pageId(l)]), ...more.map((m) => [m.title, pageId(m.offers)])]);
const NAMES: Record<string, string> = { tune520: "JBL Tune 520BT quloqchin", kettle2: "Xiaomi Electric Kettle 2 choynak", buds6play: "Redmi Buds 6 Play quloqchin", m185: "Logitech M185 sichqoncha", k380: "Logitech K380 klaviatura", xm5: "Sony WH-1000XM5 quloqchin", major5: "Marshall Major V quloqchin", wd3: "Karcher WD 3 changyutgich", band10: "Xiaomi Smart Band 10", c6u: "TP-Link Archer C6U router", me83: "Samsung ME83KRW mikroto'lqinli pech", g102: "Logitech G102 sichqoncha", c200: "Rapoo C200 veb-kamera", lbp6030: "Canon LBP6030 printer" };
/** Sahifa raqami va shu tovarning namunadagi nomi: o'xshashlari nomidan ham izlanadi. */
export const DEMO_GOODS: [id: number, title: string][] = Object.entries(DEMO_PAGES).flatMap(([k, id]) => (id === null ? [] : [[id, NAMES[k] ?? k] as [number, string]]));
