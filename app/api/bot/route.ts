import type { Update } from "grammy/types";
import { NextResponse } from "next/server";
import { receive } from "@/bot";
import { botState } from "@/server/bot-state";
import { sameText } from "@/server/crypto";

/** Telegram webhook. Sir sarlavhada keladi. Bot tayyor bo'lmasa 503: Telegram o'zi qayta yuboradi. */
export async function POST(request: Request) {
  const { bot, secret } = botState;
  if (!bot || !secret) return new NextResponse(null, { status: 503 });
  if (!sameText(request.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return new NextResponse(null, { status: 401 });
  const body = await request.text();
  if (body.length > 262_144) return new NextResponse(null, { status: 413 });
  let update: Update;
  try {
    update = JSON.parse(body) as Update;
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!Number.isSafeInteger(update?.update_id)) return new NextResponse(null, { status: 400 });
  await receive(bot, update);
  return new NextResponse(null, { status: 200 });
}
