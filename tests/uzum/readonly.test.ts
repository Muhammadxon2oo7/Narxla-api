import { readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { join } from "node:path";
import * as fc from "fast-check";
import { beforeAll, describe, expect, it, vi } from "vitest";
import operations from "./operations.json";
import { assertReadOnly, ReadOnlyViolation, READ_ROUTES, UZUM_ORIGIN } from "@/uzum/routes";

const API = "/api/seller-openapi";
const ALLOWED = ["/v1/shops", "/v1/product/shop/{shopId}", "/v1/finance/orders"];
const fill = (path: string) => new URL(API + path.replace(/\{\w+\}/g, "12345"), UZUM_ORIGIN);

describe("Uzum API'dagi har bir amal", () => {
  it("rasmiy ro'yxatda yozuvchi amallar bor, demak bu test bo'sh emas", () => {
    expect(operations.filter(([m]) => m !== "GET").length).toBeGreaterThanOrEqual(12);
  });
  it.each(operations as [string, string][])("%s %s", (method, path) => {
    const run = () => assertReadOnly(method, fill(path), false);
    if (method === "GET" && ALLOWED.includes(path)) expect(run).not.toThrow();
    else expect(run).toThrow(ReadOnlyViolation);
  });
  it("ruxsat etilgan yo'lning o'zida ham GET'dan boshqa metod o'tmaydi", () => {
    for (const path of ALLOWED)
      for (const m of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD", "get", "Get", "", "TRACE"])
        expect(() => assertReadOnly(m, fill(path), false), `${m} ${path}`).toThrow(ReadOnlyViolation);
  });
  it("ro'yxat uchta yo'ldan iborat va muzlatilgan", () => {
    expect(Object.keys(READ_ROUTES)).toEqual(["shops", "products", "orders"]);
    expect(Object.isFrozen(READ_ROUTES)).toBe(true);
  });
  it.each([
    `${API}/v1/product/12345/sendPriceData`,
    `${API}/v1/product/shop/12345/../../12345/sendPriceData`,
    `${API}/v1/product/shop/12345%2Fbarcodes%2Fprint`,
    `${API}/v1/product/shop/12345/barcodes/print`,
    `${API}/v1/shops/`,
    `${API}/v1/shops;x=1`,
    `${API}//v1/shops`,
    `${API}/v1/product/shop/0`,
    `${API}/v1/product/shop/1e5`,
    `${API}/v1/shops?_method=POST`,
    `${API}/v1/shops#x`,
  ])("hiyla yo'l o'tmaydi: %s", (path) => {
    expect(() => assertReadOnly("GET", new URL(path, UZUM_ORIGIN), false)).toThrow(ReadOnlyViolation);
  });
  it("o'xshash domenga kalit ketmaydi", () => {
    for (const o of ["http://api-seller.uzum.uz", "https://api-seller.uzum.uz.evil.com", "https://uzum.uz", "https://a:b@api-seller.uzum.uz"])
      expect(() => assertReadOnly("GET", new URL(`${API}/v1/shops`, o), false)).toThrow(ReadOnlyViolation);
  });
  it("tasodifiy metod va yo'llarda ham faqat uchta o'qish yo'li ochiq", () => {
    fc.assert(
      fc.property(fc.constantFrom("GET", "POST", "PUT", "PATCH", "DELETE"), fc.webPath(), fc.boolean(), (m, p, body) => {
        let passed = true;
        try {
          assertReadOnly(m, new URL(p || "/", UZUM_ORIGIN), body);
        } catch {
          passed = false;
        }
        expect(passed).toBe(false);
      }),
      { numRuns: 2_000 },
    );
  });
});

describe("jarayon darajasidagi to'siq: mijoz chetlab o'tilsa ham", () => {
  const network = vi.fn(async (..._args: unknown[]) => new Response("[]"));
  beforeAll(async () => {
    globalThis.fetch = network as unknown as typeof fetch;
    const { installUzumGuard } = await import("@/uzum/guard");
    installUzumGuard();
    installUzumGuard();
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("to'g'ridan-to'g'ri fetch %s tarmoqqa chiqmaydi", async (method) => {
    network.mockClear();
    for (const [, path] of operations.filter(([m]) => m !== "GET"))
      await expect(fetch(fill(path!), { method, body: "{}" })).rejects.toThrow(ReadOnlyViolation);
    await expect(fetch(new Request(fill("/v1/shops"), { method, body: "{}" }))).rejects.toThrow(ReadOnlyViolation);
    expect(network).not.toHaveBeenCalled();
  });
  it("ro'yxatda yo'q GET ham chiqmaydi (masalan, ochiq vitrina sahifasi)", async () => {
    network.mockClear();
    await expect(fetch("https://uzum.uz/ru/product/1")).rejects.toThrow(ReadOnlyViolation);
    await expect(fetch("https://api-seller.uzum.uz./api/seller-openapi/v1/shops")).rejects.toThrow(ReadOnlyViolation);
    expect(network).not.toHaveBeenCalled();
  });
  it("node:http va node:https orqali ham yo'l yopiq", () => {
    for (const mod of [http, https]) {
      expect(() => mod.request(`${UZUM_ORIGIN}${API}/v1/shops`, { method: "POST" })).toThrow(ReadOnlyViolation);
      expect(() => mod.request({ hostname: "api-seller.uzum.uz", method: "POST" })).toThrow(ReadOnlyViolation);
      expect(() => mod.request({ host: "api-seller.uzum.uz:443" })).toThrow(ReadOnlyViolation);
      expect(() => mod.get(new URL(UZUM_ORIGIN))).toThrow(ReadOnlyViolation);
    }
  });
  it("ruxsat etilgan o'qish chiqadi va yo'naltirish taqiqlanadi", async () => {
    network.mockClear();
    await fetch(fill("/v1/shops"));
    expect(network).toHaveBeenCalledOnce();
    expect(network.mock.calls[0]![1]).toMatchObject({ redirect: "error" });
  });
  it("boshqa saytlarga so'rovlar (masalan, Telegram) ishlayveradi", async () => {
    network.mockClear();
    await fetch("https://api.telegram.org/x", { method: "POST", body: "{}" });
    expect(network).toHaveBeenCalledOnce();
  });
});

describe("manba kodi", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mjs|js)$/.test(p) ? [p] : [];
    });
  const all = ["src", "app", "scripts"].flatMap(files).map((p) => ({ p, text: readFileSync(p, "utf8") }));

  it("Uzum API manzili faqat bitta faylda", () => {
    expect(all.filter((f) => f.text.includes("api-seller.uzum")).map((f) => f.p)).toEqual(["src/uzum/routes.ts"]);
  });
  it("to'siqni aylanib o'tadigan past darajali tarmoq modullari ishlatilmaydi", () => {
    const low = /from\s+["'](?:node:)?(?:http2|net|tls|dgram|child_process|undici|axios|got)["']|require\(\s*["'](?:node:)?(?:http2|net|tls|undici|child_process)["']/;
    expect(all.filter((f) => low.test(f.text)).map((f) => f.p)).toEqual([]);
  });
  it("Uzum papkasida yozishga oid birorta metod yoki amal nomi yo'q", () => {
    const write = /["'`](POST|PUT|PATCH|DELETE)["'`]|sendPriceData|\/confirm|\/cancel/;
    expect(all.filter((f) => f.p.startsWith("src/uzum") && write.test(f.text)).map((f) => f.p)).toEqual([]);
  });
});
