import { NextResponse } from "next/server";
import { decodeShare } from "@/core/share";
import { isLang } from "@/i18n";
import { card } from "@/server/card";
import { allowVisitor } from "@/server/web";

/** Havola oldindan ko'rinishi va ulashish uchun rasm. */
export async function GET(request: Request) {
  if (!(await allowVisitor("karta", 30))) return new NextResponse(null, { status: 429 });
  const q = new URL(request.url).searchParams;
  const lang = q.get("l");
  return card(isLang(lang) ? lang : "uz", decodeShare(q.get("h")));
}
