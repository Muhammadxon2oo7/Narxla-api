import { expect, it } from "vitest";
import { userByTelegram, ownerRepo } from "@/db/repo";
import { sendAlerts } from "@/bot";
import { telegram } from "./telegram";

/**
 * Namuna suhbatlar: odam ko'radigan oyna yozuvi. Matn yoki tugma o'zgarsa, test farqni ko'rsatadi.
 * Yangilash: npx vitest run tests/bot/suhbatlar.test.ts -u
 */
it.each([
  ["uz", "uz", ["Termos", "Batafsil", "Orqaga", "Chegirma qilsam-chi?", "10%", "Orqaga"]],
  ["ru", "ru", ["Термос", "Подробнее", "Назад", "А если скидка?", "10%", "Назад"]],
])("birinchi uchrashuv: %s", async (name, code, [item, ...path]) => {
  const tg = telegram();
  const p = tg.person(5, code);
  await p.send("/start");
  await p.press("e");
  await p.send("/start");
  await p.press("c:11931");
  await p.send("qimmat");
  await p.send("58");
  await p.press("r:11931:58000");
  for (const label of path) await p.tap(label);
  await p.send("79 000");
  await p.send("130 ming");
  await p.send(item!);
  await expect(tg.log.join("\n\n") + "\n").toMatchFileSnapshot(`suhbatlar/birinchi-${name}.txt`);
});

it("adashgan odam", async () => {
  const tg = telegram();
  const p = tg.person();
  for (const s of ["salom", "zzqqxx", "250", "termos", "rahmat", "/nimadir", "termos 58 000", "ellik ming"]) await p.send(s);
  await p.sendOther({ voice: { file_id: "a", file_unique_id: "a", duration: 2 } }, "[ovozli xabar]");
  await p.send("mana kalitim q1w2e3r4t5y6u7i8o9p0a1s2d3f4g5h6");
  await expect(tg.log.join("\n\n") + "\n").toMatchFileSnapshot("suhbatlar/adashgan.txt");
});

it("do'kon, xabarlar, sozlama va o'chirish", async () => {
  const tg = telegram();
  const p = tg.person();
  await p.send("/dokon");
  const u = userByTelegram(tg.db, 5);
  const repo = ownerRepo(tg.db, u.id);
  const shop = repo.saveShop(1, "Aziz savdo", "shifr");
  tg.db.prepare("UPDATE shops SET status = 'unavailable', synced_at = '2026-12-19T04:00:00.000Z' WHERE id = ?").run(shop);
  const add = (title: string, price: number, cost: number | null) => {
    const { id } = tg.db.prepare("INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, category_id, price, seen_at) VALUES (?, 'uzum', 1, ?, ?, 11931, ?, '') RETURNING id").get(shop, price, title, price) as { id: number };
    if (cost) repo.setCost(id, cost, "hand");
    return id;
  };
  const termos = add("Termos 1 litr", 79_000, 58_000);
  add("Termos 0,5 litr", 139_000, 58_000);
  add("Choynak", 99_000, null);
  await p.send("/dokon");
  const day = new Date("2026-12-19T07:00:00Z");
  tg.db.prepare("INSERT INTO alerts (user_id, shop_id, product_id, kind, price, floor, profit, created_at) VALUES (?, ?, ?, 'loss', 79000, 93300, -11000, ?)").run(u.id, shop, termos, day.toISOString());
  tg.log.push("(narx eng past chegaradan tushdi)");
  await sendAlerts(tg.bot, tg.db, "https://narxla.example", day, 0);
  await p.tap("Bu tovarni kuzatma");
  await p.send("/xabar");
  await p.tap("Kuniga bir marta");
  await p.tap("Tinch soatsiz");
  await p.tap("Kerak emas");
  await p.send("/til");
  await p.send("/ochir");
  await p.tap("Yo\u02BBq, qolsin");
  await p.send("/ochir");
  await p.tap("Ha, o\u02BBchirilsin");
  await expect(tg.log.join("\n\n") + "\n").toMatchFileSnapshot("suhbatlar/dokon.txt");
});

it("boshqa suhbatda inline rejim", async () => {
  const tg = telegram();
  const p = tg.person();
  for (const q of ["", "termos", "termos 58 000", "zzqqxx"]) await p.ask(q);
  await expect(tg.log.join("\n\n") + "\n").toMatchFileSnapshot("suhbatlar/inline.txt");
});
