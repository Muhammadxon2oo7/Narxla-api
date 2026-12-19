import { NextResponse } from "next/server";
import { db } from "@/db";
import { forward } from "@/server/api";
import { deviceUser } from "@/server/devices";
import { allow } from "@/server/limit";
import { applyRead, PageRead, watchState } from "@/server/page-read";

const HEADERS = { "Cache-Control": "no-store" };
const empty = (status: number) => new NextResponse(null, { status, headers: HEADERS });

/** Kengaytma cookie bilan emas, o'z kodi bilan kiradi: boshqa sayt bu manzilni odam nomidan chaqira olmaydi. */
function enter(request: Request): number | NextResponse {
  if (!allow("kuzatuv:all", 3_000)) return empty(429);
  const user = deviceUser(db(), /^Bearer ([\w-]{20,100})$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null);
  if (user === null) return empty(401);
  return allow(`kuzatuv:${user}`, 90) ? user : empty(429);
}
export async function GET(request: Request) {
  const far = await forward(request);
  if (far) return far;
  const user = enter(request);
  return typeof user === "number" ? NextResponse.json(watchState(db(), user), { headers: HEADERS }) : user;
}
export async function POST(request: Request) {
  const far = await forward(request);
  if (far) return far;
  const user = enter(request);
  if (typeof user !== "number") return user;
  if (Number(request.headers.get("content-length") ?? 0) > 60_000) return empty(413);
  const text = await request.text();
  if (text.length > 60_000) return empty(413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return empty(400);
  }
  const parsed = PageRead.safeParse(body);
  if (!parsed.success) return empty(400);
  const result = applyRead(db(), user, parsed.data);
  return result === "ok" ? NextResponse.json(watchState(db(), user), { headers: HEADERS }) : empty(result === "full" ? 409 : 400);
}
