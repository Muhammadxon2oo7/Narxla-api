import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { userByTelegram } from "@/db/repo";
import { verifyInitData } from "@/server/crypto";
import { allowVisitor, logIn, otherAccount, sameOrigin } from "@/server/web";

const Body = z.object({ initData: z.string().max(8_192), dark: z.boolean().optional(), agree: z.boolean().optional() });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  if (!(await allowVisitor("tg", 20))) return new NextResponse(null, { status: 429 });
  const body = Body.safeParse(await request.json().catch(() => null));
  const tg = body.success ? verifyInitData(body.data.initData, process.env.BOT_TOKEN ?? "") : null;
  if (!tg) return NextResponse.json({ ok: false }, { status: 401 });
  const user = userByTelegram(db(), tg.id, tg.language_code === "ru" ? "ru" : "uz", typeof tg.first_name === "string" ? tg.first_name : undefined);
  const other = body.data!.agree ? null : await otherAccount(user.id);
  if (other) return NextResponse.json(other, { status: 409 });
  await logIn(user.id, body.data!.dark === undefined ? undefined : body.data!.dark ? "dark" : "light");
  return NextResponse.json({ ok: true });
}
