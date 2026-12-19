import { z } from "zod";
import { api } from "@/server/api";
import { answer } from "@/server/entered";
import { sameOrigin } from "@/server/web";

const Body = z.object({ token: z.string().min(20).max(100), agree: z.boolean().optional() });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const body = Body.safeParse(await request.json().catch(() => null));
  return answer(body.success ? api.enterByLink(body.data.token, body.data.agree ?? false) : null);
}
