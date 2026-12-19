/** SellerPro kalitini tekshiradi va javobdagi sonli maydonlarni ko'rsatadi: npm run narx-manba -- 2698152 */
import { priceAt, readService, ServiceError } from "@/watch/service";

const key = process.env.SELLERPRO_KEY;
const product = Number(process.argv[2]);
if (!key || !(product > 0)) {
  console.error("SELLERPRO_KEY .env ichida bo'lsin, buyruqqa esa Uzum tovar raqami yozilsin.");
  process.exit(1);
}
try {
  const body = await readService(key, product);
  const walk = (v: unknown, path: string, depth: number): void => {
    if (typeof v === "number") console.log(`${path} = ${v}`);
    else if (v && typeof v === "object" && !Array.isArray(v) && depth < 4) for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, depth + 1);
  };
  walk(body, "", 0);
  const field = process.env.SELLERPRO_FIELD;
  if (field) console.log(`SELLERPRO_FIELD (${field}) bo'yicha narx: ${priceAt(body, field)}`);
  else console.log("Uzum sahifasidagi kartasiz narxga teng maydonni topib, uning yo'lini SELLERPRO_FIELD ga yozing.");
} catch (e) {
  console.error(e instanceof ServiceError ? `Xizmat javobi: ${e.kind}` : "Kutilmagan xato");
  process.exit(1);
}
