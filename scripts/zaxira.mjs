/** Bazadan kuniga bitta to'liq nusxa oladi, eskilarini o'chiradi. `--bir` bilan bir marta ishlab to'xtaydi. */
import { readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

const from = process.env.DATABASE_PATH || "var/narxla.db";
const dir = process.env.BACKUP_DIR || "var/zaxira";
const KEEP = 7;

async function copy() {
  const name = `narxla-${new Date().toISOString().slice(0, 10)}.db`;
  const draft = join(dir, `${name}.yarim`);
  const db = new Database(from, { fileMustExist: true });
  try {
    await db.backup(draft);
  } finally {
    db.close();
  }
  const check = new Database(draft);
  const ok = check.pragma("integrity_check", { simple: true }) === "ok";
  check.pragma("journal_mode = DELETE");
  check.close();
  if (!ok) throw new Error("nusxa buzuq");
  renameSync(draft, join(dir, name));
  for (const old of readdirSync(dir).filter((f) => /^narxla-[\d-]+\.db$/.test(f)).sort().slice(0, -KEEP)) rmSync(join(dir, old));
  console.log(JSON.stringify({ at: new Date().toISOString(), event: "backup_ok" }));
}
const job = () => copy().catch((e) => { console.error(JSON.stringify({ at: new Date().toISOString(), event: "backup_failed", kind: e.name })); process.exitCode = 1; });

await job();
if (!process.argv.includes("--bir")) {
  process.exitCode = 0;
  setInterval(job, 24 * 3_600_000);
  for (const s of ["SIGINT", "SIGTERM"]) process.once(s, () => process.exit(0));
}
