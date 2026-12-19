import { createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { needsRotation, parseKeys, seal, unseal, verifyInitData } from "@/server/crypto";
import { allow } from "@/server/limit";

const key = (n: string) => `${n}:${randomBytes(32).toString("base64")}`;

describe("do'kon kalitini shifrlash", () => {
  const ring = parseKeys(key("a1"));
  it("ochiladi va har safar boshqacha ko'rinadi", () => {
    const [x, y] = [seal("kalit", "uzum:1:2", ring), seal("kalit", "uzum:1:2", ring)];
    expect(x).not.toBe(y);
    expect(x).not.toContain("kalit");
    expect(unseal(x, "uzum:1:2", ring)).toBe("kalit");
  });
  it("boshqa foydalanuvchi yoki do'kon qatoriga ko'chirilsa ochilmaydi", () => {
    const x = seal("kalit", "uzum:1:2", ring);
    for (const c of ["uzum:2:2", "uzum:1:3"]) expect(() => unseal(x, c, ring)).toThrow("ochib bo'lmadi");
  });
  it("bitta belgi o'zgarsa ham ochilmaydi", () => {
    const x = seal("kalit", "c", ring);
    const broken = x.slice(0, -2) + (x.endsWith("AA") ? "BB" : "AA");
    expect(() => unseal(broken, "c", ring)).toThrow();
  });
  it("kalitni aylantirish: eski yozuv o'qiladi va yangilash kerakligi bilinadi", () => {
    const old = key("a1");
    const x = seal("kalit", "c", parseKeys(old));
    const both = parseKeys(`${key("a2")},${old}`);
    expect(unseal(x, "c", both)).toBe("kalit");
    expect(needsRotation(x, both)).toBe(true);
    expect(needsRotation(seal("kalit", "c", both), both)).toBe(false);
  });
  it.each(["", "a1", "a1:qisqa", "bad name:AAAA"])("noto'g'ri sozlama rad etiladi: %s", (t) => expect(() => parseKeys(t)).toThrow());
});

describe("Telegram imzosi", () => {
  const TOKEN = "sinov-token";
  const now = 1_800_000_000_000;
  const sign = (f: Record<string, string>, token = TOKEN) => {
    const check = Object.entries(f).map(([k, v]) => `${k}=${v}`).sort().join("\n");
    const hash = createHmac("sha256", createHmac("sha256", "WebAppData").update(token).digest()).update(check).digest("hex");
    return new URLSearchParams({ ...f, hash }).toString();
  };
  const good = { auth_date: String(now / 1000 - 60), query_id: "Q", user: JSON.stringify({ id: 42, first_name: "Ism" }) };
  it("to'g'ri imzo qabul qilinadi", () => expect(verifyInitData(sign(good), TOKEN, now)?.id).toBe(42));
  it("boshqa token, o'zgargan maydon, eski sana, takror hash rad etiladi", () => {
    expect(verifyInitData(sign(good, "boshqa"), TOKEN, now)).toBeNull();
    expect(verifyInitData(sign(good).replace("42", "43"), TOKEN, now)).toBeNull();
    expect(verifyInitData(sign({ ...good, auth_date: String(now / 1000 - 7_200) }), TOKEN, now)).toBeNull();
    expect(verifyInitData(sign({ ...good, auth_date: String(now / 1000 + 600) }), TOKEN, now)).toBeNull();
    expect(verifyInitData(`${sign(good)}&hash=${"0".repeat(64)}`, TOKEN, now)).toBeNull();
    expect(verifyInitData(sign({ ...good, user: "{}" }), TOKEN, now)).toBeNull();
    expect(verifyInitData(sign(good, ""), "", now)).toBeNull();
    expect(verifyInitData("", TOKEN, now)).toBeNull();
  });
});

it("so'rov cheklovi daqiqada tiklanadi", () => {
  const t = 1_000_000;
  expect([1, 2, 3].map(() => allow("x", 2, t))).toEqual([true, true, false]);
  expect(allow("x", 2, t + 30_000)).toBe(true);
  expect(allow("boshqa", 2, t)).toBe(true);
});
