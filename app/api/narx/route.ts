import { NextResponse } from "next/server";
import { api } from "@/server/api";

/** "Shu tovar bozorda necha pul": kirmagan odam ham so'raydi. Javob bazadagi sahifalardan chiqadi. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 120) ?? "";
  const quote = await api.quote(q).catch(() => undefined);
  if (!quote) return new NextResponse(null, { status: quote === null ? 429 : 502, headers: { "Retry-After": "60" } });
  return NextResponse.json(quote, { headers: { "Cache-Control": "private, max-age=300" } });
}
