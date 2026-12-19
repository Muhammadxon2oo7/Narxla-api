import { NextResponse } from "next/server";
import { api } from "@/server/api";

export async function GET() {
  const file = await api.costsFile();
  if (!file) return new NextResponse(null, { status: 401 });
  return new NextResponse(file.text, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${file.name}"`, "Cache-Control": "no-store" },
  });
}
