import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { useLoginLink as spendLoginLink } from "@/server/session";
import { allowVisitor, logIn, sameOrigin } from "@/server/web";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  if (!(await allowVisitor("kirish", 10))) return new NextResponse(null, { status: 429 });
  const body = z.object({ token: z.string().min(20).max(100) }).safeParse(await request.json().catch(() => null));
  const userId = body.success ? spendLoginLink(db(), body.data.token) : null;
  if (userId === null) return NextResponse.json({ ok: false }, { status: 401 });
  await logIn(userId);
  return NextResponse.json({ ok: true });
}
