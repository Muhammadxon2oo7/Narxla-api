/** Ochiq statistikaning dastur bilan keladigan nusxasini yangilaydi: npm run bozor. Keyin src/market/index.ts dagi sanani almashtiring. */
import { writeFileSync } from "node:fs";
import { readMarket } from "../src/market/siat";
import { tashkentDay } from "../src/tariffs";

const day = tashkentDay();
const pack = await readMarket(null, day);
const file = `data/market/siat-${day}.json`;
writeFileSync(file, `${JSON.stringify(pack)}\n`);
console.log(file, pack.index.months.at(-1), Object.keys(pack.index.rows).length, pack.store.months.at(-1), Object.keys(pack.store.rows).length);
