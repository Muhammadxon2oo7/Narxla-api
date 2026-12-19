/**
 * Narxla belgisi, 32 x 32 to'rda.
 * To'liq kvadrat narx. Burchak undan ketadigan xarajat. Ichiga o'tirgan bo'lak sizga qoladigani.
 */
export const CORNER = "M7 4h18a3 3 0 0 1 3 3v3a1 1 0 0 1-1 1H12.500a1.500 1.500 0 0 0-1.500 1.500V27a1 1 0 0 1-1 1H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z".replace(/(\.\d*?)0+(?=\D|$)/g, "$1");
export const PIECE = { x: 14, y: 14, size: 14, r: 3 } as const;
