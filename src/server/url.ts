const clean = (v: string | undefined) => v?.trim().replace(/\/$/, "");
const hosted = process.env.VERCEL_PROJECT_PRODUCTION_URL;
/** Odam ochadigan manzil. Bo'sh qoldirilgan o'zgaruvchi ham "berilmagan" hisoblanadi. */
export const appUrl = () => clean(process.env.APP_URL) || (hosted ? `https://${hosted}` : `http://localhost:${process.env.PORT || 3000}`);
/** Serverning o'z manzili: Telegram shu yerga yozadi. Sayt bilan bir joyda bo'lsa, berish shart emas. */
export const apiUrl = () => clean(process.env.API_URL) || appUrl();
