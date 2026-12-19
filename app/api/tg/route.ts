import { z } from "zod";
import { api } from "@/server/api";
import { answer } from "@/server/entered";
import { sameOrigin } from "@/server/web";

const Body = z.object({ initData: z.string().max(8_192), dark: z.boolean().optional(), agree: z.boolean().optional() });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return answer(null);
  const { initData, dark, agree } = body.data;
  return answer(api.enterByTelegram(initData, agree ?? false), dark === undefined ? undefined : dark ? "dark" : "light");
}
