import { Collector, want } from "@/collect/run";
import { SHOPS } from "@/collect/shops";
import { follow, own, seek } from "@/collect/run";
import { haulOf, openMarket, queueOf, takeHaul, type Haul, type Queue } from "@/collect/store";
import { readFileSync } from "node:fs";
import { enabled } from "@/sources/registry";

/**
 * Narx yig'uvchi: alohida jarayon. Asosiy bazaga, kalitlarga va foydalanuvchilarga yo'li yo'q.
 *   npm run yigish              doimiy ishlaydi
 *   npm run yigish -- bir       bir marta yuradi va chiqadi
 *   npm run yigish -- holat     manbalar holati
 *   npm run yigish -- yoq olcha to'xtagan manbani qayta yoqadi
 *   npm run yigish -- top "nom" bitta tovarni navbatga qo'yadi
 *
 * Sayt serverga javob bermasa, yig'ish oddiy internetdagi kompyuterda yuradi:
 *   navbat          (serverda) qidiriladigan nomlar va havolalar, stdout ga
 *   navbat-ol       (kompyuterda) shu ro'yxatni stdin dan oladi
 *   bir a,b         faqat aytilgan manbalar bilan bir marta yuradi
 *   tez a,b 180     faqat hali qidirilmagani, shuncha soniya. Qolgani bo'lsa, chiqish kodi 3: yana chaqiriladi
 *   topilgan a,b    (kompyuterda) topilgan narxlar, stdout ga
 *   topilgan-ol     (serverda) ularni stdin dan oladi
 */
const [mode = "doim", ...rest] = process.argv.slice(2);
const db = openMarket(process.env.MARKET_DB_PATH || "var/bozor.db");
const agent = process.env.COLLECT_AGENT || "price-collector/1.0";
const say = (line: Record<string, string | number>) => console.log(JSON.stringify({ at: new Date().toISOString(), ...line }));
const HOUR = 3_600_000;
const ids = (v: string | undefined) => new Set((v ?? "").split(",").map((x) => x.trim()).filter(Boolean));
/** Bu manbalar boshqa kompyuterda o'qiladi: shu yerdan so'rov yuborilmaydi. */
const elsewhere = ids(process.env.COLLECT_ELSEWHERE);
const only = ["bir", "tez", "topilgan"].includes(mode) ? ids(rest[0]) : new Set<string>();
const input = <T,>() => JSON.parse(readFileSync(0, "utf8")) as T;

async function round() {
  // Har do'kon o'z navbatida, do'konlar esa bir-biridan mustaqil: bittasi to'xtasa, qolgani davom etadi.
  const on = SHOPS.filter((s) => enabled(s.id) && !elsewhere.has(s.id) && (only.size === 0 || only.has(s.id)));
  const ends = await Promise.allSettled(on.map((shop) => new Collector({ db, shop, agent, log: say }).run()));
  ends.forEach((e, i) => say({ source: on[i]!.id, end: e.status === "fulfilled" ? e.value : "error" }));
}

/** Odam tovar qo'shib, javob kutib turibdi: shu nomlar navbatsiz qidiriladi. */
async function quick(seconds?: number): Promise<number> {
  const until = seconds ? Date.now() + seconds * 1_000 : undefined;
  const on = SHOPS.filter((s) => enabled(s.id) && !elsewhere.has(s.id) && (only.size === 0 || only.has(s.id)));
  const done = await Promise.allSettled(on.map((shop) => new Collector({ db, shop, agent, ...(until && { until }) }).quick()));
  const most = (of: "had" | "left") => Math.max(0, ...done.map((d) => (d.status === "fulfilled" ? d.value[of] : 0)));
  if (most("had") > 0) say({ quick: most("had"), left: most("left") });
  return most("left");
}

if (mode === "holat") {
  console.table(db.prepare("SELECT id, listed_at, read_at, failed, stopped_at, stop, detail FROM sources").all());
} else if (mode === "yoq") {
  const r = db.prepare("UPDATE sources SET stopped_at = NULL, stop = NULL, failed = 0 WHERE id = ?").run(rest[0] ?? "");
  say({ source: rest[0] ?? "", on: r.changes });
} else if (mode === "top") {
  want(db, rest);
  say({ wants: rest.length });
} else if (mode === "navbat") {
  console.log(JSON.stringify(queueOf(db)));
} else if (mode === "navbat-ol") {
  const q = input<Queue>();
  want(db, q.wants);
  follow(db, q.links);
  if (q.owns) own(db, q.owns);
  if (q.seeks) seek(db, q.seeks);
  say({ seeks: q.seeks?.length ?? 0, wants: q.wants.length, links: q.links.length, owns: q.owns?.length ?? 0 });
} else if (mode === "topilgan") {
  console.log(JSON.stringify(haulOf(db, [...only].filter((id) => enabled(id)), new Date(Date.now() - 72 * HOUR).toISOString())));
} else if (mode === "topilgan-ol") {
  const h = input<Haul>();
  say({ offers: h.offers.length, taken: takeHaul(db, { ...h, offers: h.offers.filter((o) => enabled(o.source)) }) });
} else if (mode === "tez") {
  if ((await quick(Number(rest[1]) || undefined)) > 0) process.exitCode = 3;
} else if (mode === "bir") {
  await round();
} else {
  for (;;) {
    await round();
    // Kuniga olti marta qaraydi, har sahifa esa 20 soatda bir martadan ko'p o'qilmaydi. Orada faqat yangi qo'shilgan tovarlar qidiriladi.
    for (const until = Date.now() + 4 * HOUR; Date.now() < until;) {
      await new Promise((r) => setTimeout(r, 20_000));
      await quick();
    }
  }
}
