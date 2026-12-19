import { NextResponse } from "next/server";
import { allowVisitor } from "@/server/web";
import { pickedCategory } from "@/server/picked";
import { searchCategories } from "@/tariffs/search";

export async function GET(request: Request) {
  if (!(await allowVisitor("toifa", 120))) return new NextResponse(null, { status: 429, headers: { "Retry-After": "30" } });
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 120) ?? "";
  return NextResponse.json(searchCategories(q, 7).flatMap((c) => pickedCategory(c) ?? []), { headers: { "Cache-Control": "public, max-age=3600" } });
}
