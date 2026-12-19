import { NextResponse } from "next/server";
import { db } from "@/db";

export function GET() {
  db().prepare("SELECT 1").get();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
