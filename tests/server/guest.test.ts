import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "@/db";
import { createGuest, createLocalUser, dropOldGuests, ownerRepo } from "@/db/repo";
import { MIGRATIONS } from "@/db/schema";
import { back, type GoodValues } from "@/server/back";
import { moveGuest, parcelOf } from "@/server/guest";
import { createKeepLink, createLoginLink, openSession, peekLoginLink, sessionUser, useLoginLink } from "@/server/session";
import { telegram } from "../bot/telegram";

const holder = globalThis as typeof globalThis & { __narxlaDb?: Db };
const GOOD: GoodValues = { market: "uzum", title: "Termos 1 litr", price: 139_000, cost: 61_000, category_id: 11931, commission: null, delivery: null, rivals: [{ name: "Uy olami", price: 132_900 }, { name: "", price: 144_000 }] };
const DAY = 86_400_000;
let db: Db;
beforeEach(() => { db = holder.__narxlaDb = openDb(":memory:"); });
afterEach(() => { vi.useRealTimers(); delete holder.__narxlaDb; });

const who = (user: number) => ({ token: openSession(db, user), lang: null, ip: "1.1.1.1" });
const userOf = (id: number) => ownerRepo(db, id).user()!;
async function withGood(user: number, v: Partial<GoodValues> = {}) {
  const r = await back.addGood(who(user), { ...GOOD, ...v });
  expect(r).toMatchObject({ ok: true });
  return r!.id!;
}

describe("qo'lda yozilgan tovar", () => {
  it("raqobatchilari bilan yoziladi, ikkinchi tovar o'sha do'konga tushadi", async () => {
    const me = createGuest(db)!;
    const id = await withGood(me);
    await withGood(me, { title: "Shapka", rivals: [] });
    await withGood(me, { title: "Kabel", market: "ozon", category_id: null, commission: 1_500, delivery: 9_000, rivals: [] });
    const repo = ownerRepo(db, me);
    expect(repo.shops().map((s) => [s.marketplace, s.key_cipher])).toEqual([["uzum", null], ["ozon", null]]);
    expect(repo.product(id)).toMatchObject({ title: "Termos 1 litr", price: 139_000, cost: 61_000, category_id: 11931 });
    expect(repo.rivals().map((r) => r.price).sort()).toEqual([132_900, 144_000]);
  });
  it("yetishmagan yoki yolg'on qiymat rad etiladi", async () => {
    const me = createGuest(db)!;
    for (const bad of [{ title: " " }, { price: 0 }, { price: 1.5 }, { category_id: 987_654_321 }, { market: "ozon", category_id: null }, { commission: 9_500 }, { rivals: Array(6).fill({ name: "x", price: 1 }) }, { admin: true }] as Partial<GoodValues>[])
      expect((await back.addGood(who(me), { ...GOOD, ...bad }))!.ok, JSON.stringify(bad)).toBe(false);
    expect(ownerRepo(db, me).shops()).toEqual([]);
    expect(await back.addGood({ token: null, lang: null, ip: "1.1.1.1" }, GOOD)).toBeNull();
  });
  it("narxni faqat egasi va faqat qo'lda yozilgan tovarda o'zgartiradi", async () => {
    const [me, other] = [createGuest(db)!, createLocalUser(db)];
    const id = await withGood(me);
    expect((await back.setPrice(who(other), id, 1_000))!.ok).toBe(false);
    expect((await back.dropGood(who(other), id))!.ok).toBe(false);
    expect((await back.setPrice(who(me), id, 131_500))!.ok).toBe(true);
    expect(ownerRepo(db, me).product(id)).toMatchObject({ price: 131_500, cost: 61_000 });
    const repo = ownerRepo(db, other);
    const keyed = repo.saveShop(1, "Kalitli", "shifr");
    db.prepare("INSERT INTO products (shop_id, marketplace, external_product, external_sku, title, price, seen_at) VALUES (?, 'uzum', 1, 1, 'Kalitli tovar', 50000, '2026-12-01')").run(keyed);
    const own = repo.products()[0]!.id;
    expect((await back.setPrice(who(other), own, 40_000))!.ok).toBe(false);
    expect((await back.dropGood(who(other), own))!.ok).toBe(false);
    expect((await back.dropGood(who(me), id))!.ok).toBe(true);
    expect(ownerRepo(db, me).products()).toEqual([]);
    expect(db.prepare("SELECT count(*) n FROM rivals").get()).toEqual({ n: 0 });
  });
});

describe("kirmagan odam", () => {
  it("kalit ulay olmaydi", async () => {
    expect(await back.connectShop(who(createGuest(db)!), { fields: { key: "k".repeat(30), agree: "on" }, file: null })).toEqual({ ok: false, error: "connect.login" });
  });
  it("cheksiz ko'paymaydi: son ham, manzildan ochish ham cheklangan", async () => {
    expect([createGuest(db, "uz", 1), createGuest(db, "uz", 1)].map((x) => x !== null)).toEqual([true, false]);
    const states = [];
    for (let i = 0; i < 8; i++) states.push((await back.begin({ token: null, lang: null, ip: "9.9.9.9" })).state);
    expect(states.filter((s) => s === "in").length).toBeLessThanOrEqual(5);
    expect(states.at(-1)).toBe("busy");
  });
  it("kirishi tugagani yoki bo'sh turgani o'chadi, faoli va haqiqiy akkaunt qoladi", async () => {
    const [idle, active, member] = [createGuest(db)!, createGuest(db)!, createLocalUser(db)];
    openSession(db, idle);
    await withGood(active);
    const left = () => db.prepare("SELECT id FROM users ORDER BY id").all().map((u) => (u as { id: number }).id);
    expect(dropOldGuests(db)).toBe(0);
    dropOldGuests(db, new Date(Date.now() + 2 * DAY));
    expect(left()).toEqual([active, member]);
    dropOldGuests(db, new Date(Date.now() + 400 * DAY));
    expect(left()).toEqual([member]);
    expect(db.prepare("SELECT (SELECT count(*) FROM shops) + (SELECT count(*) FROM products) + (SELECT count(*) FROM rivals) n").get()).toEqual({ n: 0 });
  });
});

describe("Telegramga o'tkazish", () => {
  it("tovarlar ko'chadi, belgi bir marta ishlaydi, brauzer begona akkauntga kirib qolmaydi", async () => {
    const [guest, to] = [createGuest(db)!, createLocalUser(db)];
    const session = openSession(db, guest);
    const id = await withGood(guest);
    const token = createKeepLink(db, guest);
    expect(parcelOf(db, token)).toEqual({ goods: 1, shops: ["Uzum Market"] });
    expect(moveGuest(db, token, userOf(to))).toBe("ok");
    expect(ownerRepo(db, to).product(id)).toMatchObject({ title: "Termos 1 litr" });
    expect(ownerRepo(db, to).rivals()).toHaveLength(2);
    expect(moveGuest(db, token, userOf(to))).toBe("gone");
    expect(sessionUser(db, session)).not.toBe(to);
  });
  it("kirish havolasi ma'lumot ko'chirmaydi, ko'chirish belgisi esa saytga kiritmaydi", async () => {
    const [guest, member, thief] = [createGuest(db)!, createLocalUser(db), createLocalUser(db)];
    await withGood(guest);
    await withGood(member);
    expect(moveGuest(db, createLoginLink(db, member), userOf(thief))).toBe("gone");
    expect(moveGuest(db, createKeepLink(db, member), userOf(thief))).toBe("gone");
    expect(await back.keepLink(who(member))).toBeNull();
    const keep = createKeepLink(db, guest);
    expect(peekLoginLink(db, keep)).toBeNull();
    expect(useLoginLink(db, keep)).toBeNull();
    expect(parcelOf(db, "x".repeat(43))).toBeNull();
    expect(ownerRepo(db, thief).products()).toEqual([]);
  });
  it("muddati o'tgan belgi ishlamaydi", async () => {
    const guest = createGuest(db)!;
    await withGood(guest);
    expect(moveGuest(db, createKeepLink(db, guest, Date.now() - 31 * 60_000), userOf(createLocalUser(db)))).toBe("gone");
  });
  it("sig'masa hech narsa ko'chmaydi", async () => {
    const [guest, to] = [createGuest(db)!, createLocalUser(db)];
    await withGood(guest);
    for (let i = 0; i < 10; i++) ownerRepo(db, to).saveShop(i + 1, `D${i}`, "shifr");
    expect(moveGuest(db, createKeepLink(db, guest), userOf(to))).toBe("full");
    expect(ownerRepo(db, guest).products()).toHaveLength(1);
  });
  it("bot avval so'raydi: yo'q desa joyida qoladi, ha desa ko'chadi", async () => {
    const guest = createGuest(db)!;
    await withGood(guest);
    const tg = telegram({}, "https://narxla.example", db);
    const p = tg.person(77);
    const token = createKeepLink(db, guest);
    await p.send(`/start k-${token}`);
    await p.tap("Yo\u02BBq");
    expect(ownerRepo(db, guest).products()).toHaveLength(1);
    await p.send(`/start k-${token}`);
    await p.tap("Ha, saqlansin");
    expect(tg.shown.at(-1)!.text).toContain("Saqlandi");
    const mine = db.prepare("SELECT id FROM users WHERE telegram_id = 77").get() as { id: number };
    expect(ownerRepo(db, mine.id).products()).toHaveLength(1);
    await p.send(`/start k-${token}`);
    expect(tg.shown.at(-1)!.text).toContain("Havola eskirgan");
  });
});

it("eski baza yangi shaklga o'tganda tovar, narx tarixi va kalit joyida qoladi", () => {
  const dir = mkdtempSync(join(tmpdir(), "narxla-"));
  const file = join(dir, "eski.db");
  const old = new Database(file);
  const cut = MIGRATIONS.findIndex((m) => m.includes("shops_yangi") && m.includes("guest"));
  expect(cut).toBeGreaterThan(0);
  for (const m of MIGRATIONS.slice(0, cut)) old.exec(m);
  old.pragma(`user_version = ${cut}`);
  old.exec(`INSERT INTO users (id, created_at) VALUES (1, '2026-12-01');
    INSERT INTO shops (id, user_id, marketplace, external_id, name, key_cipher, created_at) VALUES (4, 1, 'uzum', 10, 'Eski', 'shifr', '2026-12-01'), (9, 1, 'ozon', -1, 'Jadval', NULL, '2026-12-01');
    INSERT INTO products (id, shop_id, marketplace, external_product, external_sku, title, price, seen_at) VALUES (7, 4, 'uzum', 1, 1, 'Termos', 109000, '2026-12-01');
    INSERT INTO price_days (product_id, day, low, high, last) VALUES (7, '2026-12-01', 109000, 109000, 109000);
    INSERT INTO rivals (id, product_id, title, price, source, seen_at, created_at) VALUES (5, 7, 'Qo''shni', 99000, 'hand', '2026-12-01', '2026-12-01');
    INSERT INTO rival_days (rival_id, day, low, high, last) VALUES (5, '2026-12-01', 99000, 99000, 99000);`);
  old.close();
  const next = openDb(file);
  expect(ownerRepo(next, 1).shops().map((s) => [s.id, s.name, s.key_cipher])).toEqual([[4, "Eski", "shifr"], [9, "Jadval", null]]);
  expect(ownerRepo(next, 1).history(7)).toHaveLength(1);
  expect(ownerRepo(next, 1).user()!.guest).toBe(0);
  expect(ownerRepo(next, 1).rivals(7).map((r) => [r.id, r.title, r.source])).toEqual([[5, "Qo'shni", "hand"]]);
  expect(ownerRepo(next, 1).rivalHistory(5)).toHaveLength(1);
  expect(ownerRepo(next, 1).addRival(7, { external_product: null, external_sku: null, url: null, title: "Yangi", seller: null, price: 1, in_stock: true, source: "market" })).toBe(6);
  expect(ownerRepo(next, 1).addTableShop({ marketplace: "uzum", name: "Yangi", commission: null, delivery: null })).toBe(10);
  next.close();
  rmSync(dir, { recursive: true });
});
