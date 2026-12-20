import { cookies, headers } from "next/headers";
import { isLang } from "@/i18n";
import type { Back, Caller } from "./back";
import { LANG, SESSION } from "./names";

/** Berilgan bo'lsa, bu nusxa faqat sayt: baza, bot va davriy ishlar shu manzildagi serverda. */
export const backendUrl = () => process.env.BACKEND_URL?.trim().replace(/\/$/, "") || null;
export const SECRET_HEADER = "x-narxla-ichki";

type Api = { [K in keyof Back]: Back[K] extends (c: Caller, ...args: infer A) => infer R ? (...args: A) => R : never };
/** Bular kirmagan odam uchun ham ishlaydi. Qolganiga belgisiz so'rov yuborishning foydasi yo'q. */
const OPEN: ReadonlySet<string> = new Set<keyof Back>(["enterByLink", "enterByTelegram", "askEnter", "askedEnter", "market", "sources", "demoPrices", "demoKin", "quote", "begin", "lookTable"]);

/** IP faqat oldinda ishonchli proksi turganda ma'noga ega. */
export async function visitorIp(): Promise<string | null> {
  if (process.env.TRUST_PROXY !== "1" && !process.env.VERCEL) return null;
  return (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
}
async function caller(): Promise<Caller> {
  const jar = await cookies();
  const lang = jar.get(LANG)?.value;
  return { token: jar.get(SESSION)?.value ?? null, lang: isLang(lang) ? lang : null, ip: await visitorIp() };
}
async function call(name: string, args: unknown[]): Promise<unknown> {
  const who = await caller();
  if (!who.token && !OPEN.has(name)) return null;
  const url = backendUrl();
  if (!url) {
    const { back } = await import("./back");
    return (back[name as keyof Back] as (c: Caller, ...a: unknown[]) => Promise<unknown>)(who, ...args);
  }
  const response = await fetch(`${url}/api/ichki`, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(45_000),
    headers: { "Content-Type": "application/json", [SECRET_HEADER]: process.env.BACKEND_SECRET ?? "" },
    body: JSON.stringify({ name, args, who }),
  });
  if (!response.ok) throw new Error(`Server javobi: ${response.status}`);
  return response.json();
}
export const api = new Proxy({} as Api, { get: (_, name) => (...args: unknown[]) => call(String(name), args) });

/** Kengaytma va kuzatuv so'rovlari o'zgarmasdan serverga o'tadi. Cookie yuborilmaydi: ular o'z belgisi bilan ishlaydi. */
export async function forward(request: Request): Promise<Response | null> {
  const url = backendUrl();
  if (!url) return null;
  const sent = new Headers();
  for (const k of ["authorization", "content-type"]) if (request.headers.has(k)) sent.set(k, request.headers.get(k)!);
  if (Number(request.headers.get("content-length") ?? 0) > 60_000) return new Response(null, { status: 413 });
  try {
    const got = await fetch(url + new URL(request.url).pathname, {
      method: request.method, headers: sent, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
      ...(request.method === "POST" && { body: await request.text() }),
    });
    const kept = new Headers({ "Cache-Control": "no-store" });
    for (const k of ["content-type", "content-disposition"]) if (got.headers.has(k)) kept.set(k, got.headers.get(k)!);
    const body = await got.arrayBuffer();
    return new Response(body.byteLength > 0 ? body : null, { status: got.status, headers: kept });
  } catch {
    return new Response(null, { status: 503 });
  }
}
