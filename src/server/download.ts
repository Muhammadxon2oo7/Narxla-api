import { NextResponse } from "next/server";

/** Yuklab olinadigan jadval. null: odam kirmagan. */
export const download = (file: { name: string; text: string } | null) =>
  file
    ? new NextResponse(file.text, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${file.name}"`, "Cache-Control": "no-store" } })
    : new NextResponse(null, { status: 401 });
