import type { Db } from "@/db";
import { hashToken, newToken } from "./crypto";

/** Kengaytma kodi: faqat raqobatchi narxini yozish va tovar nomlarini ko'rish uchun. Saytga kirish huquqini bermaydi. */
export const DEVICES_MAX = 5;
export function createDevice(db: Db, userId: number, now = new Date()): string {
  const token = newToken();
  db.transaction(() => {
    db.prepare("DELETE FROM devices WHERE user_id = ? AND id NOT IN (SELECT id FROM devices WHERE user_id = ? ORDER BY id DESC LIMIT ?)").run(userId, userId, DEVICES_MAX - 1);
    db.prepare("INSERT INTO devices (token_hash, user_id, created_at) VALUES (?, ?, ?)").run(hashToken(token), userId, now.toISOString());
  })();
  return token;
}
export function deviceUser(db: Db, token: string | null, now = new Date()): number | null {
  if (!token || token.length > 100) return null;
  return (db.prepare("UPDATE devices SET used_at = ? WHERE token_hash = ? RETURNING user_id").get(now.toISOString(), hashToken(token)) as { user_id: number } | undefined)?.user_id ?? null;
}
export const devices = (db: Db, userId: number) => db.prepare("SELECT id, created_at, used_at FROM devices WHERE user_id = ? ORDER BY id DESC").all(userId) as { id: number; created_at: string; used_at: string | null }[];
export const removeDevice = (db: Db, userId: number, id: number) => db.prepare("DELETE FROM devices WHERE id = ? AND user_id = ?").run(id, userId).changes > 0;
