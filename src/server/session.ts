import { randomInt } from "node:crypto";
import type { Db } from "@/db";
import { hashToken, newToken } from "./crypto";

const DAY = 86_400_000;
export const SESSION_DAYS = 30;
const iso = (ms: number) => new Date(ms).toISOString();

export function openSession(db: Db, userId: number, now = Date.now()): string {
  const token = newToken();
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(iso(now));
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(hashToken(token), userId, iso(now + SESSION_DAYS * DAY));
  return token;
}
export function sessionUser(db: Db, token: string | undefined, now = Date.now()): number | null {
  if (!token || token.length > 100) return null;
  const row = db.prepare("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?").get(hashToken(token), iso(now)) as { user_id: number } | undefined;
  return row?.user_id ?? null;
}
export const closeSession = (db: Db, token: string) => void db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));

/** Botdan kompyuterga o'tish uchun bir martalik havola, 5 daqiqa. */
export function createLoginLink(db: Db, userId: number, now = Date.now()): string {
  const token = newToken();
  db.prepare("DELETE FROM login_links WHERE user_id = ? OR expires_at < ?").run(userId, iso(now));
  db.prepare("INSERT INTO login_links (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(hashToken(token), userId, iso(now + 5 * 60_000));
  return token;
}
/**
 * Mehmon yozganlarini Telegram akkauntiga o'tkazish uchun belgi. Izi boshqacha olinadi: bu belgi bilan saytga kirib bo'lmaydi,
 * kirish havolasi bilan esa hech narsa ko'chmaydi.
 */
const keepHash = (token: string) => hashToken(`saqlash:${token}`);
export function createKeepLink(db: Db, guestId: number, now = Date.now()): string {
  const token = newToken();
  db.prepare("DELETE FROM login_links WHERE user_id = ? OR expires_at < ?").run(guestId, iso(now));
  db.prepare("INSERT INTO login_links (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(keepHash(token), guestId, iso(now + 30 * 60_000));
  return token;
}
export const guestOf = (db: Db, token: string, now = Date.now()): number | null =>
  (db.prepare("SELECT l.user_id FROM login_links l JOIN users u ON u.id = l.user_id WHERE l.token_hash = ? AND l.expires_at > ? AND u.guest = 1").get(keepHash(token), iso(now)) as { user_id: number } | undefined)?.user_id ?? null;

/** Kim uchun berilganini belgini sarflamay aytadi. */
export const peekLoginLink = (db: Db, token: string, now = Date.now()): number | null =>
  (db.prepare("SELECT user_id FROM login_links WHERE token_hash = ? AND expires_at > ?").get(hashToken(token), iso(now)) as { user_id: number } | undefined)?.user_id ?? null;
export function useLoginLink(db: Db, token: string, now = Date.now()): number | null {
  const row = db.prepare("DELETE FROM login_links WHERE token_hash = ? RETURNING user_id, expires_at").get(hashToken(token)) as
    | { user_id: number; expires_at: string }
    | undefined;
  return row && row.expires_at > iso(now) ? row.user_id : null;
}

/**
 * Saytning o'zidan boshlanadigan kirish. Ikki belgi: biri Telegram havolasida ketadi (`ask`), ikkinchisi faqat so'ragan
 * brauzerda qoladi (`secret`). Botda odam saytda turgan raqamni tanlaydi, keyin shu brauzerning o'zi kiradi.
 */
const ASK_MS = 5 * 60_000;
export function createAsk(db: Db, now = Date.now()): { ask: string; secret: string; code: number } {
  const [ask, secret, code] = [newToken(), newToken(), randomInt(10, 100)];
  db.prepare("DELETE FROM asks WHERE expires_at <= ?").run(iso(now));
  db.prepare("INSERT INTO asks (ask_hash, secret_hash, code, expires_at) VALUES (?, ?, ?, ?)").run(hashToken(ask), hashToken(secret), code, iso(now + ASK_MS));
  return { ask, secret, code };
}
/** Bot uchun: hali tasdiqlanmagan so'rov va tanlash uchun uchta raqam. */
export function askCodes(db: Db, ask: string, now = Date.now()): number[] | null {
  const row = db.prepare("SELECT code FROM asks WHERE ask_hash = ? AND user_id IS NULL AND expires_at > ?").get(hashToken(ask), iso(now)) as { code: number } | undefined;
  if (!row) return null;
  const set = new Set([row.code]);
  while (set.size < 3) set.add(randomInt(10, 100));
  return [...set].sort((a, b) => a - b);
}
/** Raqam mos kelmasa, so'rov o'chadi: taxmin qilib bo'lmaydi. */
export function confirmAsk(db: Db, ask: string, code: number, userId: number, now = Date.now()): "ok" | "wrong" | "gone" {
  if (!askCodes(db, ask, now)) return "gone";
  if (db.prepare("UPDATE asks SET user_id = ? WHERE ask_hash = ? AND code = ?").run(userId, hashToken(ask), code).changes > 0) return "ok";
  dropAsk(db, ask);
  return "wrong";
}
export const dropAsk = (db: Db, ask: string) => void db.prepare("DELETE FROM asks WHERE ask_hash = ? AND user_id IS NULL").run(hashToken(ask));
export const askedBy = (db: Db, secret: string, now = Date.now()) =>
  db.prepare("SELECT code, user_id FROM asks WHERE secret_hash = ? AND expires_at > ?").get(hashToken(secret), iso(now)) as { code: number; user_id: number | null } | undefined;
export const spendAsk = (db: Db, secret: string) => void db.prepare("DELETE FROM asks WHERE secret_hash = ?").run(hashToken(secret));
