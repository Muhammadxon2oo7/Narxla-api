/** Narx keyingi o'zgarishgacha o'sha-o'sha turadi. Birinchi ko'rilgan kundan oldin chiziq yo'q. */
export function fill(axis: string[], seen: { day: string; last: number }[], today: number): (number | null)[] {
  let [i, value] = [0, null as number | null];
  return axis.map((day, n) => {
    while (i < seen.length && seen[i]!.day <= day) value = seen[i++]!.last;
    return n === axis.length - 1 ? today : value;
  });
}
/** O'q bo'linmalari yaxlit sonlarda: odam narxni shunday o'ylaydi. */
export function ticks(low: number, high: number): number[] {
  const raw = Math.max(high - low, 500) / 3;
  const ten = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * ten).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) out.push(v);
  return out;
}
