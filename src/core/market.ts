/** Qo'llab-quvvatlanadigan marketlar. "other": o'z do'koni, Instagram, Telegram va boshqa joylar. */
export const MARKETS = ["uzum", "yandex", "wildberries", "ozon", "other"] as const;
/** Yangi do'kon uchun taklif qilinadiganlari. Yandex Market O'zbekistonda yopilgan, oldin qo'shilgan do'konlar ishlayveradi. */
export const OFFERED = MARKETS.filter((m) => m !== "yandex");
export type Market = (typeof MARKETS)[number];
export const isMarket = (v: unknown): v is Market => MARKETS.includes(v as Market);

/** Bir odam qo'sha oladigan do'konlar va bitta jadval hajmi. */
export const MAX_SHOPS = 10;
export const MAX_FILE = 3_500_000;
