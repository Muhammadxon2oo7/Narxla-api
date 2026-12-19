import { MAX_SHOPS } from "@/core/market";
import type { Db } from "@/db";
import { ownerRepo, type User } from "@/db/repo";
import { guestOf } from "./session";

export interface Parcel {
  goods: number;
  shops: string[];
}
/** Belgi ortida nima turgani: odam nimani qabul qilayotganini ko'rib rozi bo'ladi. */
export function parcelOf(db: Db, token: string): Parcel | null {
  const guest = guestOf(db, token);
  if (guest === null) return null;
  const repo = ownerRepo(db, guest);
  return { goods: repo.products().length, shops: repo.shops().map((s) => s.name) };
}

/**
 * Mehmonning do'konlari Telegram akkauntiga o'tadi. Faqat ma'lumot ko'chadi, brauzerdagi kirish belgisi emas:
 * begona havolani tasdiqlagan odamning akkaunti havola egasiga ochilib qolmaydi.
 */
export function moveGuest(db: Db, token: string, to: User): "ok" | "gone" | "full" {
  const guest = guestOf(db, token);
  return guest === null ? "gone" : moveFrom(db, guest, to);
}
/** Shu brauzerning o'zi kirganda belgi kerak emas: kimligi kirish belgisidan ma'lum. */
export function moveFrom(db: Db, guest: number, to: User): "ok" | "gone" | "full" {
  return db.transaction(() => {
    if (guest === to.id || to.guest) return "gone";
    const [from, target] = [ownerRepo(db, guest), ownerRepo(db, to.id)];
    const [mine, theirs] = [from.shops(), target.shops()];
    if (mine.length === 0) return "gone";
    if (mine.length + theirs.length > MAX_SHOPS) return "full";
    const next = db.prepare("SELECT min(coalesce(min(external_id), 0), 0) - 1 n FROM shops WHERE user_id = ? AND marketplace = ?");
    for (const s of mine) {
      const { n } = next.get(to.id, s.marketplace) as { n: number };
      db.prepare("UPDATE shops SET user_id = ?, external_id = ? WHERE id = ?").run(to.id, n, s.id);
      db.prepare("UPDATE alerts SET user_id = ? WHERE shop_id = ?").run(to.id, s.id);
    }
    // Akkaunt hali bo'sh bo'lsa, hisob sozlamalari ham birga keladi.
    const g = from.user()!;
    if (theirs.length === 0) target.updateSettings({ tax_regime: g.tax_regime, ads: g.ads, returns: g.returns, payout: g.payout, margin: g.margin });
    db.prepare("DELETE FROM users WHERE id = ?").run(guest);
    return "ok";
  })();
}
