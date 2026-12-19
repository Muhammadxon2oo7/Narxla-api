/** Oddiy xotiradagi cheklov: bitta jarayon uchun yetarli. */
const buckets = new Map<string, { left: number; at: number }>();

export function allow(key: string, perMinute: number, now = Date.now()): boolean {
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (now - b.at > 60_000) buckets.delete(k);
  const b = buckets.get(key) ?? { left: perMinute, at: now };
  b.left = Math.min(perMinute, b.left + ((now - b.at) / 60_000) * perMinute);
  b.at = now;
  buckets.set(key, b);
  if (b.left < 1) return false;
  b.left -= 1;
  return true;
}
