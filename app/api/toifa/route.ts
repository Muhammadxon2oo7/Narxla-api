import { NextResponse } from "next/server";
import { allowVisitor, currentLang } from "@/server/web";
import { pickedCategory } from "@/server/picked";
import { searchCategories } from "@/tariffs/search";

export async function GET(request: Request) {
  if (!(await allowVisitor("toifa", 120))) return new NextResponse(null, { status: 429, headers: { "Retry-After": "30" } });
  const lang = await currentLang();
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 120) ?? "";
  return NextResponse.json(searchCategories(q, 7).flatMap((c) => pickedCategory(c, lang) ?? []), { headers: { "Cache-Control": "private, max-age=600", Vary: "Cookie" } });
}
