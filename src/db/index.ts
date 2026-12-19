import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { MIGRATIONS } from "./schema";

export type Db = Database.Database;

export function openDb(file: string): Db {
  if (file !== ":memory:") mkdirSync(dirname(resolve(file)), { recursive: true, mode: 0o700 });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = OFF");
  db.pragma("busy_timeout = 5000");
  db.pragma("secure_delete = ON");
  const version = db.pragma("user_version", { simple: true }) as number;
  if (version > MIGRATIONS.length) throw new Error("Baza bu dasturdan yangiroq versiyada");
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]!);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
  // Jadval qayta qurilganda bog'liq yozuvlar o'chib ketmasin: tekshiruv migratsiyadan keyin yoqiladi.
  if ((db.pragma("foreign_key_check") as unknown[]).length > 0) throw new Error("Bazada uzilgan bog'lanish bor");
  db.pragma("foreign_keys = ON");
  return db;
}

/** O'chirilgan kalit va nomlar jurnal faylida ham qolmasin. */
export const scrub = (db: Db) => void db.pragma("wal_checkpoint(TRUNCATE)");

const holder = globalThis as typeof globalThis & { __narxlaDb?: Db };
export const db = (): Db => (holder.__narxlaDb ??= openDb(process.env.DATABASE_PATH || "var/narxla.db"));
