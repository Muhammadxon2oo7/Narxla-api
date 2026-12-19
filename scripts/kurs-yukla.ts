/** Valyuta kursining dastur bilan keladigan nusxasi: npm run kurs. Keyin src/market/cbu.ts dagi sanani almashtiring. */
import { writeFileSync } from "node:fs";
import { monthStarts, readRates, type RateDay } from "../src/market/cbu";
import { tashkentDay } from "../src/tariffs";

const today = tashkentDay();
const all = new Map<string, RateDay>();
for (const d of [...monthStarts(today), today]) {
  const r = await readRates(d);
  all.set(r.day, r);
  await new Promise((r) => setTimeout(r, 1_500));
}
const file = `data/market/cbu-${today}.json`;
writeFileSync(file, `${JSON.stringify([...all.values()])}\n`);
console.log(file, all.size);
