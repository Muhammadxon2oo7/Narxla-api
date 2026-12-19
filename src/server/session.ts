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
/** Kim uchun berilganini belgini sarflamay aytadi. */
export const peekLoginLink = (db: Db, token: string, now = Date.now()): number | null =>
  (db.prepare("SELECT user_id FROM login_links WHERE token_hash = ? AND expires_at > ?").get(hashToken(token), iso(now)) as { user_id: number } | undefined)?.user_id ?? null;
export function useLoginLink(db: Db, token: string, now = Date.now()): number | null {
  const row = db.prepare("DELETE FROM login_links WHERE token_hash = ? RETURNING user_id, expires_at").get(hashToken(token)) as
    | { user_id: number; expires_at: string }
    | undefined;
  return row && row.expires_at > iso(now) ? row.user_id : null;
}
