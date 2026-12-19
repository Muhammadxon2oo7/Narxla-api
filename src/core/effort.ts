import type { Som } from "./money";

/** Narx tushirilganda avvalgi foyda uchun necha barobar ko'p sotish kerak, o'ndan bir aniqlikda. */
export const effort = (x: { profit: Som; gain: Som | null }) => (x.gain === null || x.profit <= 0 ? null : x.gain <= 0 ? 99 : Math.min(99, Math.ceil((x.profit * 10) / x.gain) / 10));
/** Bundan ko'p sotish talab qilinsa, raqobatchiga yetib olish tavsiya qilinmaydi. */
export const FAR = 3;
