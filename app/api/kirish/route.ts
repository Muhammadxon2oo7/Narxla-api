import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { peekLoginLink, useLoginLink as spendLoginLink } from "@/server/session";
import { allowVisitor, logIn, otherAccount, sameOrigin } from "@/server/web";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  if (!(await allowVisitor("kirish", 10))) return new NextResponse(null, { status: 429 });
  const body = z.object({ token: z.string().min(20).max(100), agree: z.boolean().optional() }).safeParse(await request.json().catch(() => null));
  const known = body.success ? peekLoginLink(db(), body.data.token) : null;
  const other = known === null || body.data!.agree ? null : await otherAccount(known);
  if (other) return NextResponse.json(other, { status: 409 });
  const userId = body.success ? spendLoginLink(db(), body.data.token) : null;
  if (userId === null) return NextResponse.json({ ok: false }, { status: 401 });
  await logIn(userId);
  return NextResponse.json({ ok: true });
}
