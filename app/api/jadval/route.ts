import { NextResponse } from "next/server";
import { board } from "@/server/board";
import { exportCsv } from "@/server/csv";
import { currentLang, owner } from "@/server/web";
import { tashkentDay } from "@/tariffs";

export async function GET() {
  const o = await owner();
  if (!o) return new NextResponse(null, { status: 401 });
  const products = o.repo.products();
  return new NextResponse(exportCsv(await currentLang(), board(o.user, products, () => []).items, products), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="narxla-${tashkentDay()}.csv"`, "Cache-Control": "no-store" },
  });
}
