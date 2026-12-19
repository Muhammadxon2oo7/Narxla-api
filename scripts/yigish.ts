import { Collector, want } from "@/collect/run";
import { SHOPS } from "@/collect/shops";
import { openMarket } from "@/collect/store";
import { enabled } from "@/sources/registry";

/**
 * Narx yig'uvchi: alohida jarayon. Asosiy bazaga, kalitlarga va foydalanuvchilarga yo'li yo'q.
 *   npm run yigish              doimiy ishlaydi
 *   npm run yigish -- bir       bir marta yuradi va chiqadi
 *   npm run yigish -- holat     manbalar holati
 *   npm run yigish -- yoq olcha to'xtagan manbani qayta yoqadi
 *   npm run yigish -- top "nom" bitta tovarni navbatga qo'yadi
 */
const [mode = "doim", ...rest] = process.argv.slice(2);
const db = openMarket(process.env.MARKET_DB_PATH || "var/bozor.db");
const agent = process.env.COLLECT_AGENT || "price-collector/1.0";
const say = (line: Record<string, string | number>) => console.log(JSON.stringify({ at: new Date().toISOString(), ...line }));
const HOUR = 3_600_000;

async function round() {
  // Har do'kon o'z navbatida, do'konlar esa bir-biridan mustaqil: bittasi to'xtasa, qolgani davom etadi.
  const on = SHOPS.filter((s) => enabled(s.id));
  const ends = await Promise.allSettled(on.map((shop) => new Collector({ db, shop, agent, log: say }).run()));
  ends.forEach((e, i) => say({ source: on[i]!.id, end: e.status === "fulfilled" ? e.value : "error" }));
}

if (mode === "holat") {
  console.table(db.prepare("SELECT id, listed_at, read_at, failed, stopped_at, stop, detail FROM sources").all());
} else if (mode === "yoq") {
  const r = db.prepare("UPDATE sources SET stopped_at = NULL, stop = NULL, failed = 0 WHERE id = ?").run(rest[0] ?? "");
  say({ source: rest[0] ?? "", on: r.changes });
} else if (mode === "top") {
  want(db, rest);
  say({ wants: rest.length });
} else if (mode === "bir") {
  await round();
} else {
  for (;;) {
    await round();
    // Kuniga olti marta qaraydi, har sahifa esa 20 soatda bir martadan ko'p o'qilmaydi.
    await new Promise((r) => setTimeout(r, 4 * HOUR));
  }
}
