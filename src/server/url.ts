/** Bo'sh qoldirilgan o'zgaruvchi ham "berilmagan" hisoblanadi. */
export const appUrl = () => process.env.APP_URL?.replace(/\/$/, "") || `http://localhost:${process.env.PORT || 3000}`;
