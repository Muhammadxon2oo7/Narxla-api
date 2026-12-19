import { cookies, headers } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { ownerRepo, type Lang, type OwnerRepo, type User } from "@/db/repo";
import { isLang } from "@/i18n";
import { allow } from "./limit";
import { appUrl } from "./url";
import { closeSession, openSession, SESSION_DAYS, sessionUser } from "./session";

export const SESSION = "narxla";
export const LANG = "til";
export const THEME = "mavzu";

/** Telegram veb-versiyasi sahifani ramka ichida ochadi: https'da cookie shunga mos, mahalliyda oddiy. */
const cookieBase = () => (appUrl().startsWith("https:") ? ({ path: "/", secure: true, sameSite: "none", partitioned: true } as const) : ({ path: "/", sameSite: "lax" } as const));
const YEAR = 365 * 86_400;

export interface Owner {
  user: User;
  repo: OwnerRepo;
}
export const owner = cache(async (): Promise<Owner | null> => {
  const token = (await cookies()).get(SESSION)?.value;
  if (!token) return null;
  const id = sessionUser(db(), token);
  if (id === null) return null;
  const repo = ownerRepo(db(), id);
  const user = repo.user();
  return user ? { user, repo } : null;
});
export const currentLang = cache(async (): Promise<Lang> => {
  const chosen = (await cookies()).get(LANG)?.value;
  if (isLang(chosen)) return chosen;
  return (await owner())?.user.lang ?? "uz";
});

export async function rememberLang(lang: Lang) {
  (await cookies()).set(LANG, lang, { ...cookieBase(), maxAge: YEAR });
}
export async function logIn(userId: number, theme?: "light" | "dark") {
  const jar = await cookies();
  jar.set(SESSION, openSession(db(), userId), { ...cookieBase(), httpOnly: true, maxAge: SESSION_DAYS * 86_400 });
  const user = ownerRepo(db(), userId).user();
  if (user) jar.set(LANG, user.lang, { ...cookieBase(), maxAge: YEAR });
  if (theme) jar.set(THEME, theme, { ...cookieBase() });
}
/**
 * Brauzerda boshqa akkaunt ochiq tursa, uni jim almashtirmaymiz: begona havola odamni o'z akkauntiga kiritib,
 * keyin ulangan do'konni qo'lga olishi mumkin. null: to'siq yo'q. Aks holda almashtirish uchun rozilik kerak.
 */
export async function otherAccount(userId: number): Promise<{ from: string; to: string } | null> {
  const now = await owner();
  if (!now || now.user.id === userId) return null;
  return { from: accountName(now.user), to: accountName(ownerRepo(db(), userId).user()!) };
}
export const accountName = (u: Pick<User, "id" | "name">) => u.name ?? `#${u.id}`;

export async function logOut() {
  const jar = await cookies();
  const token = jar.get(SESSION)?.value;
  if (token) closeSession(db(), token);
  jar.delete({ name: SESSION, ...cookieBase() });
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

/** IP faqat oldinda ishonchli proksi turganda ma'noga ega, aks holda hamma uchun bitta kengroq chegara. */
export async function allowVisitor(what: string, perMinute: number): Promise<boolean> {
  const ip = process.env.TRUST_PROXY === "1" ? (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() : null;
  return ip ? allow(`${what}:${ip}`, perMinute) : allow(`${what}:all`, perMinute * 20);
}
