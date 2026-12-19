import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "@/db";
import { createGuest, ownerRepo, userByTelegram } from "@/db/repo";
import { back, type GoodValues } from "@/server/back";
import { openSession, sessionUser } from "@/server/session";
import { telegram } from "../bot/telegram";

const holder = globalThis as typeof globalThis & { __narxlaDb?: Db };
const GOOD: GoodValues = { market: "uzum", title: "Termos 1 litr", price: 139_000, cost: 61_000, category_id: 11931, commission: null, delivery: null, rivals: [] };
const visitor = (token: string | null = null, ip = "7.7.7.7") => ({ token, lang: null, ip });
let db: Db;
let tg: ReturnType<typeof telegram>;
beforeEach(() => { db = holder.__narxlaDb = openDb(":memory:"); tg = telegram({}, "https://narxla.example", db); });
afterEach(() => { vi.useRealTimers(); delete holder.__narxlaDb; });

/** Botda ulangan do'kon: egasi saytga hali biror marta ham kirmagan. */
function botOwner(telegramId = 5) {
  const id = userByTelegram(db, telegramId).id;
  ownerRepo(db, id).saveShop(900 + telegramId, "Botda ulangan do'kon", "shifr");
  return id;
}
const ask = async (token: string | null = null) => (await back.askEnter(visitor(token)))!;
const buttons = () => tg.shown.at(-1)!.buttons.flat().map((b) => b.text);

describe("saytga Telegram orqali kirish", () => {
  it("botda ulangan do'kon brauzerda ham ochiladi", async () => {
    const id = botOwner();
    const a = await ask();
    expect(await back.askedEnter(visitor(), a.secret, false)).toEqual({ state: "wait", code: a.code });
    const me = tg.person(5);
    await me.send(`/start a-${a.ask}`);
    expect(tg.calls.map((c) => c.method)).not.toContain("deleteMessage");
    expect(buttons().filter((b) => /^\d\d$/.test(b))).toHaveLength(3);
    await me.tap(String(a.code));
    const r = await back.askedEnter(visitor(), a.secret, false);
    if (r.state !== "in") throw new Error(r.state);
    expect(sessionUser(db, r.session)).toBe(id);
    expect((await back.me(visitor(r.session)))!.shops.map((s) => s.name)).toEqual(["Botda ulangan do'kon"]);
    // Belgi bir martalik.
    expect((await back.askedEnter(visitor(), a.secret, false)).state).toBe("no");
  });
  it("boshqa raqam bosilsa so'rov bekor bo'ladi, rad etilsa ham", async () => {
    botOwner();
    const me = tg.person(5);
    const a = await ask();
    await me.send(`/start a-${a.ask}`);
    await me.tap(buttons().find((b) => /^\d\d$/.test(b) && b !== String(a.code))!);
    expect((await back.askedEnter(visitor(), a.secret, false)).state).toBe("no");
    const b = await ask();
    await me.send(`/start a-${b.ask}`);
    await me.tap("Men so\u02BBramadim");
    expect((await back.askedEnter(visitor(), b.secret, false)).state).toBe("no");
  });
  it("5 daqiqadan keyin ishlamaydi, havoladagi belgining o'zi bilan kirib bo'lmaydi, bazada ochiq turmaydi", async () => {
    botOwner(55);
    const me = tg.person(55);
    const a = await ask();
    expect((await back.askedEnter(visitor(), a.ask, false)).state).toBe("no");
    const dump = JSON.stringify(db.prepare("SELECT * FROM asks").all());
    expect(dump).not.toContain(a.ask);
    expect(dump).not.toContain(a.secret);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 5 * 60_000 + 1 });
    await me.send(`/start a-${a.ask}`);
    expect(tg.shown.at(-1)!.text).toContain("eskirgan");
    expect((await back.askedEnter(visitor(null, "5.5.5.5"), a.secret, false)).state).toBe("no");
  });
  it("tasdiqlangan so'rovni boshqa odam o'ziga o'tkazib ololmaydi", async () => {
    const id = botOwner();
    const a = await ask();
    await tg.person(5).send(`/start a-${a.ask}`);
    await tg.person(5).tap(String(a.code));
    await tg.person(6).send(`/start a-${a.ask}`);
    expect(tg.shown.at(-1)!.text).toContain("eskirgan");
    const r = await back.askedEnter(visitor(), a.secret, false);
    expect(r.state === "in" && sessionUser(db, r.session)).toBe(id);
  });
  it("kirmasdan yozgan tovarlari akkauntiga o'tadi, boshqa akkaunt ochiq bo'lsa avval so'raladi", async () => {
    const id = botOwner();
    const guest = createGuest(db)!;
    const session = openSession(db, guest);
    expect(await back.addGood(visitor(session), GOOD)).toMatchObject({ ok: true });
    const a = await ask(session);
    await tg.person(5).send(`/start a-${a.ask}`);
    await tg.person(5).tap(String(a.code));
    expect((await back.askedEnter(visitor(session), a.secret, false)).state).toBe("in");
    expect(ownerRepo(db, id).products().map((p) => p.title)).toEqual(["Termos 1 litr"]);
    expect(sessionUser(db, session)).toBeNull();

    const other = openSession(db, botOwner(6));
    const b = await ask(other);
    await tg.person(5).send(`/start a-${b.ask}`);
    await tg.person(5).tap(String(b.code));
    expect(await back.askedEnter(visitor(other), b.secret, false)).toMatchObject({ state: "other" });
    expect((await back.askedEnter(visitor(other), b.secret, true)).state).toBe("in");
  });
});
