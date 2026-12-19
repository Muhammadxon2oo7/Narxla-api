/** Jurnal: faqat oldindan ruxsat etilgan maydonlar. Kalit, ism, narx va xato matni yozilmaydi. */
type Field = "shop" | "kind" | "status" | "ms" | "count" | "route" | "job";
export function log(event: string, fields: Partial<Record<Field, string | number | null>> = {}): void {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) return;
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...fields }));
}
export const errorKind = (e: unknown): string => (e instanceof Error ? e.name : "unknown");
