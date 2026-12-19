import { cookies } from "next/headers";
import { cache } from "react";
import type { Lang, User } from "@/db/repo";
import { isLang } from "@/i18n";
import { api, visitorIp } from "./api";
import { allow } from "./limit";
import { ASK, LANG, SESSION, THEME } from "./names";
import { appUrl } from "./url";

export { THEME } from "./names";
const SESSION_DAYS = 30;

/** Telegram veb-versiyasi sahifani ramka ichida ochadi: https'da cookie shunga mos, mahalliyda oddiy. */
const cookieBase = () => (appUrl().startsWith("https:") ? ({ path: "/", secure: true, sameSite: "none", partitioned: true } as const) : ({ path: "/", sameSite: "lax" } as const));
const YEAR = 365 * 86_400;

/** Kim kirgani, do'konlari va o'qilmagan xabarlari. Bitta sahifada bir marta so'raladi. */
export const me = cache(() => api.me());
export const currentLang = cache(async (): Promise<Lang> => {
  const chosen = (await cookies()).get(LANG)?.value;
  if (isLang(chosen)) return chosen;
  return (await me().catch(() => null))?.user.lang ?? "uz";
});

export async function rememberLang(lang: Lang) {
  (await cookies()).set(LANG, lang, { ...cookieBase(), maxAge: YEAR });
}
export async function keepSession(session: string, lang: Lang, theme?: "light" | "dark") {
  const jar = await cookies();
  jar.set(SESSION, session, { ...cookieBase(), httpOnly: true, maxAge: SESSION_DAYS * 86_400 });
  jar.set(LANG, lang, { ...cookieBase(), maxAge: YEAR });
  if (theme) jar.set(THEME, theme, { ...cookieBase() });
}
export const accountName = (u: Pick<User, "id" | "name">) => u.name ?? `#${u.id}`;

export async function dropSession() {
  (await cookies()).delete({ name: SESSION, ...cookieBase() });
}

/** Kirish so'rovining siri kod o'qiy olmaydigan cookie'da turadi: sahifa yangilansa ham so'rov davom etadi. */
export async function keepAskCookie(ask: string, secret: string) {
  (await cookies()).set(ASK, `${ask}.${secret}`, { ...cookieBase(), httpOnly: true, maxAge: 300 });
}
export async function askCookie(): Promise<{ ask: string; secret: string } | null> {
  const m = /^([\w-]{20,60})\.([\w-]{20,60})$/.exec((await cookies()).get(ASK)?.value ?? "");
  return m ? { ask: m[1]!, secret: m[2]! } : null;
}
export async function dropAskCookie() {
  (await cookies()).delete({ name: ASK, ...cookieBase() });
}

/** POST faqat shu saytning o'z sahifasidan. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  try {
    return origin !== null && (new URL(origin).host === host || origin === new URL(appUrl()).origin);
  } catch {
    return false;
  }
}

/** IP noma'lum bo'lsa, hamma uchun bitta kengroq chegara. */
export async function allowVisitor(what: string, perMinute: number): Promise<boolean> {
  const ip = await visitorIp();
  return ip ? allow(`${what}:${ip}`, perMinute) : allow(`${what}:all`, perMinute * 20);
}
