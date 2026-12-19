import { NextResponse } from "next/server";
import { z } from "zod";
import { isLang } from "@/i18n";
import type { Lang } from "@/db/repo";
import { backendUrl, SECRET_HEADER } from "@/server/api";
import { back, type Caller } from "@/server/back";
import { sameText } from "@/server/crypto";
import { errorKind, log } from "@/server/log";

/** 3,5 MB jadval base64 bilan shunga sig'adi. */
const MAX = 6_000_000;
const Call = z.object({
  name: z.string().max(40),
  args: z.array(z.unknown()).max(5),
  who: z.object({ token: z.string().max(100).nullable(), lang: z.string().nullable(), ip: z.string().max(64).nullable() }),
});
const empty = (status: number) => new NextResponse(null, { status, headers: { "Cache-Control": "no-store" } });

/** Alohida turgan saytning yagona eshigi. Sir berilmagan bo'lsa, umuman yo'q. Kimligi bundan tashqari har safar kirish belgisidan tekshiriladi. */
export async function POST(request: Request) {
  const secret = process.env.BACKEND_SECRET ?? "";
  if (backendUrl() || secret.length < 32) return empty(404);
  if (!sameText(request.headers.get(SECRET_HEADER) ?? "", secret)) return empty(401);
  if (Number(request.headers.get("content-length") ?? 0) > MAX) return empty(413);
  const text = await request.text();
  if (text.length > MAX) return empty(413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return empty(400);
  }
  const parsed = Call.safeParse(body);
  if (!parsed.success) return empty(400);
  const { name, args, who } = parsed.data;
  if (!Object.hasOwn(back, name)) return empty(404);
  try {
    const job = back[name as keyof typeof back] as (c: Caller, ...a: unknown[]) => Promise<unknown>;
    const result = await job({ ...who, lang: isLang(who.lang) ? (who.lang as Lang) : null }, ...args);
    return NextResponse.json(result ?? null, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    log("job_failed", { job: "ichki", kind: errorKind(e) });
    return empty(500);
  }
}
