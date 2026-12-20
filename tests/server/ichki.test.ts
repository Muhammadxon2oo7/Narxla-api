import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/ichki/route";
import { openDb, type Db } from "@/db";
import { createLocalUser, ownerRepo } from "@/db/repo";
import { SECRET_HEADER } from "@/server/api";
import { openSession } from "@/server/session";

const SECRET = "s".repeat(40);
const holder = globalThis as typeof globalThis & { __narxlaDb?: Db };
const call = (name: string, args: unknown[] = [], token: string | null = null, secret = SECRET) =>
  POST(new Request("http://x/api/ichki", { method: "POST", headers: { [SECRET_HEADER]: secret }, body: JSON.stringify({ name, args, who: { token, lang: null, ip: null } }) }));

describe("sayt va server orasidagi eshik", () => {
  let db: Db, a: number, b: number;
  beforeEach(() => {
    db = holder.__narxlaDb = openDb(":memory:");
    [a, b] = [createLocalUser(db), createLocalUser(db)];
    vi.stubEnv("BACKEND_SECRET", SECRET);
    vi.stubEnv("BACKEND_URL", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); delete holder.__narxlaDb; });

  it("sir berilmagan yoki kalta bo'lsa, eshik umuman yo'q", async () => {
    for (const s of ["", "kalta"]) {
      vi.stubEnv("BACKEND_SECRET", s);
      expect((await call("me", [], null, s)).status).toBe(404);
    }
  });
  it("sayt nusxasida ham yo'q", async () => {
    vi.stubEnv("BACKEND_URL", "https://api.example");
    expect((await call("me")).status).toBe(404);
  });
  it("noto'g'ri sir 401, notanish nom 404, buzuq so'rov 400", async () => {
    expect((await call("me", [], null, "x".repeat(40))).status).toBe(401);
    for (const n of ["constructor", "__proto__", "toString", "yoq"]) expect((await call(n)).status).toBe(404);
    expect((await POST(new Request("http://x", { method: "POST", headers: { [SECRET_HEADER]: SECRET }, body: "{" }))).status).toBe(400);
  });
  it("sir yetarli emas: kirish belgisi bo'lmasa hech narsa berilmaydi", async () => {
    for (const n of ["me", "shopPage", "costsFile", "deleteAccount"]) expect(await (await call(n)).json()).toBeNull();
    expect(await (await call("me", [], "soxta-belgi")).json()).toBeNull();
  });
  it("ochiq statistika kirmagan odamga ham beriladi, unda shaxsiy narsa yo'q", async () => {
    expect(Object.keys(await (await call("market")).json()).sort()).toEqual(["checkedOn", "index", "store"]);
  });
  it("har kim faqat o'zinikini ko'radi va o'zgartiradi, shifrlangan kalit chiqmaydi", async () => {
    const shop = ownerRepo(db, a).saveShop(1, "A do'koni", "a1.shifr");
    const [ta, tb] = [openSession(db, a), openSession(db, b)];
    const mine = await (await call("me", [], ta)).text();
    expect(mine).toContain("A do'koni");
    expect(mine).not.toContain("shifr");
    expect((await (await call("me", [], tb)).json()).shops).toEqual([]);
    expect(await (await call("unplugShop", [shop], tb)).json()).toMatchObject({ ok: false });
    expect(await (await call("unplugShop", [shop], ta)).json()).toEqual({ ok: true });
  });
  it("paket faqat o'ziga yoziladi, notanish nom va kirmagan odam rad etiladi", async () => {
    const [ta, tb] = [openSession(db, a), openSession(db, b)];
    expect(await (await call("pickPlan", ["pro"], ta)).json()).toEqual({ ok: true });
    expect(await (await call("pickPlan", ["tekin"], ta)).json()).toMatchObject({ ok: false });
    expect(await (await call("planPage", [], ta)).json()).toEqual({ chosen: "pro", use: { goods: 0, shops: 0, key: false } });
    expect((await (await call("planPage", [], tb)).json()).chosen).toBeNull();
    expect(await (await call("pickPlan", ["pro"])).json()).toBeNull();
  });
});
