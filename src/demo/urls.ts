import prices from "../../data/demo/narxlar-2026-12-19.json";

/** Namuna do'kondagi haqiqiy tovar sahifalari. */
export const DEMO_URLS = [...new Set(Object.values(prices.goods).flat().map((o) => o.url))];
