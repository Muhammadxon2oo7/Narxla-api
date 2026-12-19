import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "@/server/api";
import type { Asked } from "@/server/back";
import { answer } from "@/server/entered";
import { qrOf } from "@/server/qr";
import { askCookie, dropAskCookie, keepAskCookie, sameOrigin } from "@/server/web";

const Body = z.object({ start: z.boolean().optional(), agree: z.boolean().optional() });

const waiting = (bot: string, ask: string, code: number) => {
  const link = `https://t.me/${bot}?start=a-${ask}`;
  return NextResponse.json({ code, link, qr: qrOf(link) }, { status: 202 });
};

/** `start`: yangi so'rov ochiladi yoki sahifa yangilangan bo'lsa, eskisi davom etadi. Aks holda faqat javob kutiladi. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const body = Body.safeParse(await request.json().catch(() => null));
  const bot = process.env.BOT_USERNAME;
  if (!body.success || !bot) return new Response(null, { status: 503 });
  const { start, agree } = body.data;
  try {
    const kept = await askCookie();
    const got: Asked = kept ? await api.askedEnter(kept.secret, agree ?? false) : { state: "no" };
    if (got.state === "wait") return waiting(bot, kept!.ask, got.code);
    if (got.state === "full") return NextResponse.json({ full: true }, { status: 409 });
    if (got.state !== "no" || !start) {
      if (got.state === "in" || got.state === "no") await dropAskCookie();
      return await answer(Promise.resolve(got));
    }
    const fresh = await api.askEnter();
    if (!fresh) return new Response(null, { status: 429 });
    await keepAskCookie(fresh.ask, fresh.secret);
    return waiting(bot, fresh.ask, fresh.code);
  } catch {
    return new Response(null, { status: 503 });
  }
}
