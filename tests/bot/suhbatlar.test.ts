import { afterEach, expect, it, vi } from "vitest";
import { userByTelegram, ownerRepo } from "@/db/repo";
import { sendAlerts } from "@/bot";
import { telegram } from "./telegram";

afterEach(() => void vi.useRealTimers());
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
    const { id } = tg.db.prepare("INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, category_id, price, seen_at) VALUES (?, 'uzum', ?, ?, ?, 11931, ?, '') RETURNING id").get(shop, price, price, title, price) as { id: number };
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

it("raqobatchi havolasi va tavsiyalar", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-19T05:00:00Z") });
  const tg = telegram();
  const p = tg.person(7);
  await p.send("https://uzum.uz/uz/product/termos-polat-424242?skuId=77");
  const u = userByTelegram(tg.db, 7);
  const repo = ownerRepo(tg.db, u.id);
  const shop = repo.saveShop(1, "Aziz savdo", "shifr");
  const add = (n: number, title: string, price: number, cost: number | null) => {
    const { id } = tg.db.prepare("INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, category_id, price, seen_at) VALUES (?, 'uzum', ?, ?, ?, 11931, ?, '') RETURNING id").get(shop, n, n, title, price) as { id: number };
    if (cost) repo.setCost(id, cost, "hand");
  };
  add(1, "Choynak", 99_000, null);
  add(2, "Termos 1 litr", 119_000, 58_000);
  await p.send("/tavsiya");
  await p.send("uzum.uz/uz/product/termos-polat-424242?skuId=77&utm_source=x1");
  await p.tap("Termos 1 litr");
  await p.send("qimmat ekan");
  await p.send("112");
  await p.tap("112 000 so\u02BBm");
  await p.send("https://uzum.uz/uz/product/kok-termos-55");
  await p.send("70 000");
  await p.tap("Termos 1 litr");
  await p.tap("Tavsiyalar");
  await p.send("https://uzum.uz/uz/product/choynak-1");
  await p.send("https://uzum.uz/uz/category/termos");
  tg.log.push("(besh kun o'tdi, ertalab)");
  vi.setSystemTime(new Date("2026-12-24T05:00:00Z"));
  await sendAlerts(tg.bot, tg.db, "https://narxla.example", new Date(), 0);
  await sendAlerts(tg.bot, tg.db, "https://narxla.example", new Date(), 0);
  await p.tap("termos polat, 112 000 so\u02BBm");
  await p.send("60 000");
  await p.tap("Tekshirdim, to\u02BBg\u02BBri");
  await p.tap("Keyingisi: kok termos");
  await p.send("115 000");
  await p.send("/dokon");
  await p.send("termos 58 000");
  await expect(tg.log.join("\n\n") + "\n").toMatchFileSnapshot("suhbatlar/raqobatchi.txt");
});

it("shubhali raqobatchi va yanglish narx", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-19T05:00:00Z") });
  const tg = telegram();
  const p = tg.person(8);
  await p.send("/dokon");
  const u = userByTelegram(tg.db, 8);
  const repo = ownerRepo(tg.db, u.id);
  const shop = repo.saveShop(1, "Aziz savdo", "shifr");
  const add = (n: number, title: string, price: number, cost: number) => {
    const { id } = tg.db.prepare("INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, category_id, price, seen_at) VALUES (?, 'uzum', ?, ?, ?, 11931, ?, '') RETURNING id").get(shop, n, n, title, price) as { id: number };
    repo.setCost(id, cost, "hand");
    return id;
  };
  const litre = add(1, "Termos 1 litr", 119_000, 58_000);
  await p.send("https://uzum.uz/uz/product/termos-stalnoy-500-ml-55");
  await p.tap("Yo\u02BBq, kerak emas");
  expect(repo.rivals(litre)).toEqual([]);
  const half = add(2, "Termos 0,5 litr", 79_000, 30_000);
  const phone = add(3, "iPhone 13 128GB", 7_900_000, 6_000_000);
  await p.send("https://uzum.uz/uz/product/termos-stalnoy-500-ml-55 75 000");
  await p.tap("Termos 1 litr");
  await p.tap("Boshqa tovarim");
  await p.tap("Termos 0,5 litr");
  expect(repo.rivals(half).map((r) => r.price)).toEqual([75_000]);
  await p.send("https://uzum.uz/uz/product/smartfon-apple-iphone-14-128gb-66");
  await p.tap("iPhone 13 128GB");
  await p.send("ha");
  await p.send("45 000");
  await p.tap("Qayta yozaman");
  await p.send("780 000");
  await p.send("7 800 000");
  expect(repo.rivals(phone).map((r) => r.price)).toEqual([7_800_000]);
  await p.send("https://uzum.uz/uz/product/termos-polat-77 10 900");
  await p.tap("Termos 1 litr");
  await p.tap("Ha, to\u02BBg\u02BBri");
  expect(repo.rivals(litre).map((r) => r.price)).toEqual([10_900]);
  await p.press("i:10900");
  await expect(tg.log.join("\n\n") + "\n").toMatchFileSnapshot("suhbatlar/shubhali.txt");
});

it("bir nechta raqobatchi narxi birdaniga", async () => {
  const tg = telegram();
  const p = tg.person(9);
  await p.send("termos 58 000");
  await p.press("r:11931:58000");
  await p.send("119 000, 124 000, 131 000, 115 000, 12 000");
  await p.send("140 ming\n128 ming\n135 ming");
  await p.send("60, 65, 70");
  await p.send("119 000, qimmat, 120 000");
  await expect(tg.log.join("\n\n") + "\n").toMatchFileSnapshot("suhbatlar/bir-nechta-narx.txt");
});
