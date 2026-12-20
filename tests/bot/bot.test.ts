import { GrammyError } from "grammy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { digestDue, isQuiet, outgoing } from "@/bot/alerts";
import { sendAlerts } from "@/bot";
import { behind } from "@/bot/shop";
import { markNudged, nudges } from "@/bot/watch";
import { encodeShare } from "@/core/share";
import { ownerRepo, userByTelegram, type Product } from "@/db/repo";
import { translator } from "@/i18n";
import { kinFrom } from "@/server/kin";
import { telegram } from "./telegram";

let tg: ReturnType<typeof telegram>;
let me: ReturnType<ReturnType<typeof telegram>["person"]>;
beforeEach(() => {
  tg = telegram();
  me = tg.person();
});
afterEach(() => void vi.useRealTimers());
const methods = () => tg.calls.map((c) => c.method);
const CODE = encodeShare({ cat: 11931, price: 109_000, margin: 2_000, form: { cost: 58_000, litres: null, tax: "yatt", ads: 500, returns: 500, payout: "biweekly", other: 0, delivery: null } })!;

describe("suhbat oynasi", () => {
  it("/start dan natijagacha uch qadam, oynada ikki xabar", async () => {
    await me.send("/start");
    await me.tap("Ayollar ko\u02BBylagi");
    await me.send("50 ming");
    expect(tg.shown).toHaveLength(2);
    expect(tg.shown[1]!.text).toContain("Kamida 82 300");
  });
  it("batafsil va chegirma shu xabarning o'zida ochiladi, orqaga qaytsa natija aynan o'zi", async () => {
    await me.send("/hisob termos 58 000");
    await me.press((tg.shown[0]!.buttons[0]![0] as { callback_data: string }).callback_data);
    const before = { ...tg.shown[0]! };
    for (const label of ["Batafsil", "Orqaga", "Chegirma qilsam-chi?", "10%", "Orqaga"]) await me.tap(label);
    expect(tg.shown).toHaveLength(1);
    expect(tg.shown[0]).toMatchObject({ text: before.text, buttons: before.buttons });
  });
  it("boshqa tovar yangi xabar bo'ladi, oldingi natija turadi", async () => {
    await me.press("r:14546:50000");
    const n = tg.shown.length;
    await me.tap("Boshqa tovar");
    expect(tg.shown).toHaveLength(n + 1);
    expect(tg.shown[n - 1]!.text).toContain("Kamida 82 300");
  });
  it("tugma ikki marta bosilsa bitta javob, bitta yangilanish ikki marta kelsa ham", async () => {
    await me.press("n", 1);
    await me.press("n", 1);
    expect(tg.shown).toHaveLength(1);
    const same = { update_id: 900_001, message: { message_id: 1, date: 0, chat: { id: 5, type: "private", first_name: "x" }, from: { id: 5, is_bot: false, first_name: "x" }, text: "termos" } };
    await tg.bot.handleUpdate(same as never);
    await tg.bot.handleUpdate(same as never);
    expect(tg.shown).toHaveLength(2);
  });
  it("juda eski xabarni o'zgartirib bo'lmasa, javob yangi xabar bo'lib keladi", async () => {
    await me.press("m:14546:50000", 1);
    expect(tg.shown).toHaveLength(1);
    expect(tg.shown[0]!.text).toContain("qayerga ketadi");
  });
  it("bitta odamning parallel kelgan xabarlari tartib bilan ishlanadi", async () => {
    await Promise.all([me.send("/start"), me.press("c:14546"), me.send("50 ming"), me.send("79 000")]);
    expect(tg.shown.at(-1)!.text).toContain("79 000");
    expect(tg.shown.at(-1)!.text).toContain("zarar");
  });
  it("/calc har qadami 200 ms dan tez", async () => {
    await me.send("/calc termos");
    const started = performance.now();
    await me.send("/calc termos 58 000");
    expect(performance.now() - started).toBeLessThan(200);
    expect(JSON.stringify(tg.shown.at(-1)!.buttons)).toMatch(/r:\d+:58000/);
  });
  it("guruhda jim turadi", async () => {
    await tg.bot.handleUpdate({ update_id: 1, message: { message_id: 1, date: 0, chat: { id: -100, type: "supergroup", title: "g" }, from: { id: 5, is_bot: false, first_name: "x" }, text: "termos 58 000" } } as never);
    expect(tg.calls).toEqual([]);
  });
  it("ovoz, rasm va stikerga yo'l ko'rsatadi, notanish buyruqqa yordam chiqadi", async () => {
    await me.sendOther({ voice: { file_id: "a", file_unique_id: "a", duration: 2 } });
    expect(tg.shown[0]!.text).toContain("faqat yozuvni tushunaman");
    await me.send("/nimadir");
    expect(tg.shown[1]!.text).toContain("/ochir");
  });
  it("til Telegram'dan olinadi, almashtirilsa eslab qolinadi", async () => {
    const ru = tg.person(7, "ru");
    await ru.send("/start");
    expect(tg.shown[0]!.text).toContain("Какой товар");
    await ru.press("l:uzc");
    expect(ownerRepo(tg.db, userByTelegram(tg.db, 7).id).user()!.lang).toBe("uzc");
    expect(tg.shown.at(-1)!.text).toContain("Қандай товар");
  });
  it("kompyuter havolasi bir martalik, yangilansa eskisi o'ladi", async () => {
    await me.send("/dokon");
    await me.tap("Kompyuter uchun havola");
    const first = tg.shown[0]!.text;
    expect(first).toMatch(/https:\/\/narxla\.example\/kirish#[\w-]{43}$/);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 1_000 });
    await me.tap("Yangi havola");
    expect(tg.shown[0]!.text).not.toBe(first);
    expect(tg.db.prepare("SELECT count(*) n FROM login_links").get()).toEqual({ n: 1 });
  });
});

describe("xavfsizlik va maxfiylik", () => {
  it("chatga yozilgan kalit o'chiriladi va hech qayerda saqlanmaydi", async () => {
    const key = "q1w2e3r4t5y6u7i8o9p0a1s2d3f4g5h6";
    for (const form of [key, `/start ${key}`, `mana kalit ${key}`]) {
      tg.calls.length = 0;
      await me.send(form);
      expect(tg.calls[0]!.method).toBe("deleteMessage");
      expect(tg.shown.at(-1)!.text).toContain("Kalitni chatga yozmang");
      expect(JSON.stringify(tg.calls)).not.toContain(key);
    }
    const caption = { photo: [{ file_id: "a", file_unique_id: "a", width: 1, height: 1 }], caption: key };
    tg.calls.length = 0;
    await me.sendOther(caption);
    expect(tg.calls[0]!.method).toBe("deleteMessage");
    expect((await me.ask(key)).results).toEqual([]);
    expect(Buffer.from(tg.db.serialize()).includes(key)).toBe(false);
  });
  it("juda uzun xabar botni to'xtatmaydi", async () => {
    const started = performance.now();
    await me.send(`/hisob termos 1${" ".repeat(4_000)}!!!!!!!!!!!!`);
    expect(performance.now() - started).toBeLessThan(500);
  });
  it("ma'lumotni o'chirish: so'raydi, tasdiqdan keyin odam va suhbat bazada qolmaydi", async () => {
    await me.send("/hisob termos");
    await me.send("/ochir");
    expect(tg.shown.at(-1)!.text).toContain("Qaytarib bo\u02BBlmaydi");
    await me.tap("Ha, o\u02BBchirilsin");
    for (const table of ["users", "chats"]) expect(tg.db.prepare(`SELECT count(*) n FROM ${table}`).get()).toEqual({ n: 0 });
  });
  it("eski \"ha\" tugmasi o'chirmaydi, qaytadan so'raydi", async () => {
    await me.send("/start");
    await me.press(`x:${Math.floor(Date.now() / 60_000) - 11}`);
    expect(tg.shown.at(-1)!.text).toContain("o\u02BBchirilsinmi");
    expect(tg.db.prepare("SELECT count(*) n FROM users").get()).toEqual({ n: 1 });
  });
  it("/holat faqat egasiga", async () => {
    const own = telegram({ owners: [5] });
    await own.person(5).send("/holat");
    expect(own.shown[0]!.text).toContain("Bot ishlayapti");
    await own.person(6).send("/holat");
    expect(own.shown[1]!.text).not.toContain("Bot ishlayapti");
  });
  it("birovning tovarini kuzatuvdan chiqarib bo'lmaydi", async () => {
    const id = product(6);
    await me.press(`q:${id}`);
    expect(tg.db.prepare("SELECT muted FROM products WHERE id = ?").get(id)).toEqual({ muted: 0 });
  });
});

describe("ulashish va inline rejim", () => {
  it("/start h-kod jo'natuvchining hisobini o'zgarishsiz ochadi", async () => {
    await me.send(`/start ${CODE}`);
    expect(tg.shown[0]!.text).toContain("109 000");
    expect(tg.shown[0]!.text).toContain("10 894");
    await me.send("/start h-buzilgan");
    expect(tg.shown[1]!.text).toContain("Qanday tovar sotasiz?");
  });
  it("inline: summa bilan natija, summasiz komissiya, bo'sh bo'lsa yo'l ko'rsatadi", async () => {
    const full = await me.ask("termos 58 000");
    expect(full.results.length).toBeGreaterThan(0);
    expect(full.results[0]!.title).toContain("Kamida");
    expect(full.results[0]!.description).toContain("qanchaga olganingiz");
    expect((await me.ask("termos")).results[0]!.description).toContain("komissiyasi");
    const none = await me.ask("");
    expect([none.results.length, none.button?.text]).toEqual([0, "Tovar va narxini yozing, masalan: termos 58 000"]);
    expect((await me.ask(CODE)).results).toHaveLength(1);
    // Inline so'rovning o'zi odamni bazaga yozmaydi.
    expect(tg.db.prepare("SELECT count(*) n FROM users").get()).toEqual({ n: 0 });
  });
  it("inline o'chiq yoki https yo'q bo'lsa, ishlamaydigan tugma chiqmaydi", async () => {
    const local = telegram({}, "http://localhost:3000");
    (local.bot.botInfo as { supports_inline_queries: boolean }).supports_inline_queries = false;
    await local.person().press("r:14546:50000");
    expect(local.shown[0]!.buttons.flat().map((b) => b.text)).toEqual(["Batafsil", "Chegirma qilsam-chi?", "Boshqa tovar"]);
  });
});

describe("ishonchlilik", () => {
  it("Telegram sekinroq desa, kutib qayta yuboradi", async () => {
    tg.state.refuse = { code: 429, text: "Too Many Requests", retry: 0, times: 1 };
    await me.send("/start");
    expect(methods()).toEqual(["sendMessage", "sendMessage"]);
    expect(tg.shown).toHaveLength(1);
  });
  it("yangilanish rejimida hammaga bitta javob, ma'lumot yozilmaydi", async () => {
    const paused = telegram({ paused: true });
    await paused.person().send("/start");
    await paused.person().press("n");
    expect(paused.shown).toHaveLength(1);
    expect(paused.shown[0]!.text).toContain("Yangilanish ketyapti");
    expect(methods().length).toBe(0);
    expect(paused.db.prepare("SELECT count(*) n FROM users").get()).toEqual({ n: 0 });
  });
  it("1 000 odam birdan yozsa: hammaga javob, har biri o'rtacha 5 ms dan tez", async () => {
    const started = performance.now();
    await Promise.all(Array.from({ length: 1_000 }, async (_, i) => {
      const p = tg.person(1_000 + i, i % 3 ? "uz" : "ru");
      await p.send("/start");
      await p.press("c:14546");
      await p.send("50 000");
    }));
    const ms = performance.now() - started;
    expect(tg.shown).toHaveLength(2_000);
    expect(tg.shown.filter((m) => m.text.includes("82 300"))).toHaveLength(1_000);
    expect(ms / 3_000).toBeLessThan(5);
  });
});

function product(telegramId: number, muted = 0): number {
  const user = userByTelegram(tg.db, telegramId);
  const shop = tg.db.prepare("INSERT INTO shops (user_id, marketplace, external_id, name, key_cipher, created_at) VALUES (?, 'uzum', 1, 's', 'x', '') ON CONFLICT DO UPDATE SET name = 's' RETURNING id").get(user.id) as { id: number };
  return (tg.db.prepare("INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, price, seen_at, muted) VALUES (?, 'uzum', 1, ?, 'Termos', 79000, '', ?) RETURNING id").get(shop.id, Math.floor(Math.random() * 1e9), muted) as { id: number }).id;
}

describe("ogohlantirishlar", () => {
  const day = new Date("2026-12-19T07:00:00Z"); // Toshkentda 12:00
  const night = new Date("2026-12-19T20:00:00Z"); // 01:00
  const add = (kind: string, count = 1, at = day, withProduct = false) => {
    const user = userByTelegram(tg.db, 5);
    const item = withProduct ? product(5) : null;
    for (let i = 0; i < count; i++) tg.db.prepare("INSERT INTO alerts (user_id, product_id, kind, price, floor, profit, created_at) VALUES (?, ?, ?, 79000, 82300, -2201, ?)").run(user.id, item, kind, at.toISOString());
    return item;
  };
  const send = (now: Date) => sendAlerts(tg.bot, tg.db, "https://narxla.example", now, 0);
  const set = (v: object) => ownerRepo(tg.db, userByTelegram(tg.db, 5).id).updateSettings(v);

  it("bir marta yuboriladi, narxni nusxalash bor, narxni o'zgartirish yo'q", async () => {
    add("loss", 1, day, true);
    await send(day);
    await send(day);
    expect(tg.shown).toHaveLength(1);
    expect(tg.shown[0]!.text).toContain("2 201");
    expect(tg.shown[0]!.buttons.flat()).toMatchObject([{ text: "Batafsil" }, { copy_text: { text: "82300" } }, { text: "Bu tovarni kuzatma" }]);
  });
  it("kuzatma bosilsa tugma almashadi, xabar o'zgarmaydi, qaytarsa bo'ladi", async () => {
    const id = add("loss", 1, day, true)!;
    await send(day);
    const { text } = tg.shown[0]!;
    await me.tap("Bu tovarni kuzatma");
    expect(tg.db.prepare("SELECT muted FROM products WHERE id = ?").get(id)).toEqual({ muted: 1 });
    expect(tg.shown).toHaveLength(1);
    expect(tg.shown[0]!.text).toBe(text);
    tg.db.prepare("UPDATE alerts SET sent_at = NULL").run();
    expect(outgoing(tg.db, day)).toEqual([]);
    await me.tap("Yana kuzatib tur");
    expect(outgoing(tg.db, day)).toHaveLength(1);
  });
  it("tinch soatda faqat zarar, ovozsiz; qolgani ertalab. Tinch soatni odam o'zi tanlaydi", async () => {
    expect([isQuiet(night, 23, 8), isQuiet(day, 23, 8), isQuiet(night, 0, 0), isQuiet(day, 12, 13)]).toEqual([true, false, false, true]);
    add("loss", 1, night);
    add("attention", 1, night);
    await send(night);
    expect(tg.calls).toHaveLength(1);
    expect(tg.calls[0]!.payload.disable_notification).toBe(true);
    set({ quiet_from: 0, quiet_to: 0 });
    await send(night);
    expect(tg.calls).toHaveLength(2);
    expect(tg.calls[1]!.payload.disable_notification).toBe(false);
  });
  it("kunlik ro'yxat: ertalab soat 9 da bitta xabar, keyingisi ertaga", async () => {
    expect(digestDue(new Date("2026-12-19T03:59:00Z"), 23, 8)).toBeNull();
    expect(digestDue(day, 23, 8)!.toISOString()).toBe("2026-12-19T04:00:00.000Z");
    set({ digest: 1 });
    add("loss", 2, new Date("2026-12-18T10:00:00Z"));
    add("loss", 1, new Date("2026-12-19T05:00:00Z"));
    await send(new Date("2026-12-19T03:00:00Z"));
    expect(tg.shown).toHaveLength(0);
    await send(day);
    await send(new Date("2026-12-19T09:00:00Z"));
    expect(tg.shown).toHaveLength(1);
    expect(tg.shown[0]!.text).toContain("2 ta tovar");
    await send(new Date("2026-12-20T04:01:00Z"));
    expect(tg.shown).toHaveLength(2);
  });
  it("ko'p bo'lsa bitta ro'yxat, eskisi umuman yuborilmaydi, o'chirilgan bo'lsa jim", async () => {
    add("loss", 12);
    add("loss", 1, new Date(day.getTime() - 2 * 86_400_000));
    const [one, ...rest] = outgoing(tg.db, day);
    expect(rest).toEqual([]);
    expect(one!.ids).toHaveLength(12);
    expect(one!.reply.text).toContain("Yana 2 ta");
    set({ notify: 0 });
    expect(outgoing(tg.db, day)).toEqual([]);
  });
  it("bot to'xtatilgan bo'lsa, boshqa yozilmaydi; tarmoq xatosida keyin qayta uriniladi", async () => {
    add("loss");
    tg.state.refuse = { code: 500, text: "xato" };
    await expect(send(day)).rejects.toBeInstanceOf(GrammyError);
    expect(outgoing(tg.db, day)).toHaveLength(1);
    tg.state.refuse = { code: 403, text: "bot was blocked by the user" };
    await send(day);
    expect(outgoing(tg.db, day)).toEqual([]);
  });
});

describe("raqobatchi va tavsiya", () => {
  const stock = (price = 119_000) => {
    const u = userByTelegram(tg.db, 5);
    const repo = ownerRepo(tg.db, u.id);
    const shop = repo.saveShop(1, "Aziz savdo", "shifr");
    const { id } = tg.db.prepare("INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, category_id, price, seen_at) VALUES (?, 'uzum', 1, 1, 'Termos', 11931, ?, '') RETURNING id").get(shop, price) as { id: number };
    repo.setCost(id, 58_000, "hand");
    return { u, repo, id };
  };
  it("https'siz havola kalit deb o'chirilmaydi", async () => {
    stock();
    await me.send("uzum.uz/uz/product/termos-polat-424242?skuId=77");
    expect(methods()).not.toContain("deleteMessage");
    expect(tg.shown.at(-1)!.text).toContain("termos polat");
  });
  it("begona odamning tovari, raqobatchisi va tugmasi ochilmaydi", async () => {
    const { repo, id } = stock();
    const rival = repo.addRival(id, { external_product: 9, external_sku: null, url: null, title: "Boshqa", seller: null, price: 100_000, in_stock: true, source: "hand" })!;
    const other = tg.person(6);
    for (const data of [`a:${id}`, `v:${rival}`, `y:${rival}`]) {
      await other.press(data);
      expect(tg.shown.at(-1)).toMatchObject({ chat: 6 });
      expect(tg.shown.at(-1)!.text).toContain("topilmadi");
    }
    await other.press(`o:${id}`);
    expect(tg.shown.at(-1)!.text).toContain("havolasini");
    expect(repo.rival(rival)!.price).toBe(100_000);
  });
  it("suratga o'xshagan buzuq tugma hech narsani buzmaydi", async () => {
    stock();
    for (const data of ["a:-1", "a:abc", "v:", "u:", "u:999", "y:1e99", "o:0", "t:9"]) await me.press(data);
    expect(tg.texts().join()).not.toContain("javob bera olmadim");
  });
  it("juda tez yozilsa, bot jim turadi va xato demaydi", async () => {
    const fast = tg.person(77);
    for (let n = 0; n < 65; n++) await fast.send("salom");
    await fast.press("t");
    expect(tg.shown).toHaveLength(60);
    expect(tg.texts().join()).not.toContain("javob bera olmadim");
  });
  it("eslatma: tinch soatda, xabar o'chirilganda va uch kun ichida takror yuborilmaydi", () => {
    const { u, repo, id } = stock();
    repo.addRival(id, { external_product: 9, external_sku: null, url: null, title: "Boshqa", seller: null, price: 100_000, in_stock: true, source: "hand" });
    const at = (d: number, h: number) => new Date(Date.UTC(2030, 0, d, h - 5));
    expect(nudges(tg.db, at(10, 7))).toEqual([]);
    expect(nudges(tg.db, at(10, 10))).toHaveLength(1);
    markNudged(tg.db, u.id, at(10, 10));
    expect(nudges(tg.db, at(12, 10))).toEqual([]);
    expect(nudges(tg.db, at(13, 10))).toHaveLength(1);
    repo.updateSettings({ notify: 0 });
    expect(nudges(tg.db, at(13, 10))).toEqual([]);
    repo.updateSettings({ notify: 1 });
    repo.muteProduct(id, true);
    expect(nudges(tg.db, at(13, 10))).toEqual([]);
  });
});

describe("do'kon holatida raqobat", () => {
  const good = (id: number, title: string, sold30: number) => ({ id, title, sold30, active: 1, marketplace: "uzum", external_product: id }) as Product;
  const seen = (own: number) => kinFrom({ price: own, orders: 1, week: null, reviews: null, rating: null, photos: null, kinds: 1, out: 0, image: null, url: "", seen_at: "2026-12-19T04:00:00Z", category: null },
    [300, 200, 100, 2, 1].map((orders, i) => ({ id: i + 1, shop: "Do'kon", source: "uzum", key: "d", title: "O'xshash", url: `https://uzum.uz/${i}`, inStock: true, seen_at: "2026-12-19T04:00:00Z", score: 90, same: false, odd: false, watched: false, image: null, price: orders > 50 ? 40_000 : 60_000, orders, week: null, reviews: null, rating: null, photos: null, kinds: 1, out: 0 })), "O'xshash");
  it("orqada qolgan tovarlar ko'p sotilganidan boshlab aytiladi, solishtiradigani bo'lmasa jim turadi", () => {
    const t = translator("uz");
    const text = behind(t, [good(1, "Kam sotilgani", 2), good(2, "Ko'p sotilgani <b>", 90), good(3, "Arzoni", 50)], (p) => seen(p.id === 3 ? 30_000 : 80_000))!;
    expect(text).toContain("2 ta tovar");
    expect(text.indexOf("sotilgani &lt;b&gt;")).toBeLessThan(text.indexOf("Kam sotilgani"));
    expect(text).not.toContain("Arzoni");
    expect(text).toMatch(/80\u00A0000.*40\u00A0000/);
    expect(behind(t, [good(1, "Yolg'iz", 5)], () => null)).toBeNull();
  });
});
