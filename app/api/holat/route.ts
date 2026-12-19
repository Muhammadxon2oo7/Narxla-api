import { NextResponse } from "next/server";
import { db } from "@/db";
import { forward } from "@/server/api";
import { botHealth } from "@/server/bot-state";

/** Sayt ishlasa 200. Bot alohida maydonda: Telegram yiqilsa, sayt qayta ishga tushirilmasin. */
export async function GET(request: Request) {
  const far = await forward(request);
  if (far) return far;
  db().prepare("SELECT 1").get();
  return NextResponse.json({ ok: true, bot: botHealth() }, { headers: { "Cache-Control": "no-store" } });
}
