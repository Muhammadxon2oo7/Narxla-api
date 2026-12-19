import { NextResponse } from "next/server";
import { db } from "@/db";
import { botHealth } from "@/server/bot-state";

/** Sayt ishlasa 200. Bot alohida maydonda: Telegram yiqilsa, sayt qayta ishga tushirilmasin. */
export function GET() {
  db().prepare("SELECT 1").get();
  return NextResponse.json({ ok: true, bot: botHealth() }, { headers: { "Cache-Control": "no-store" } });
}
