import { readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import http2 from "node:http2";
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
  it("har yo'lning parametrlari aniq ro'yxat", () => {
    expect(Object.values(READ_ROUTES).map((r) => [...r.params])).toEqual([[], ["page", "size", "filter", "sortBy", "order"], ["page", "size", "group", "dateFrom", "dateTo", "shopIds"]]);
  });
  it("ruxsat etilgan yo'lda istalgan parametr bilan ham faqat tanasiz GET o'tadi", () => {
    const params = fc.dictionary(fc.constantFrom("page", "size", "filter", "sortBy", "order", "group", "price", "action", "_method", "shopIds"), fc.oneof(fc.nat(12).map(String), fc.string()));
    fc.assert(fc.property(fc.constantFrom(...ALLOWED), fc.constantFrom("GET", "POST", "PUT", "PATCH", "DELETE"), params, fc.boolean(), (path, method, query, body) => {
      const url = fill(path);
      for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
      const known = Object.values(READ_ROUTES).find((r) => r.pattern.test(url.pathname))!.params;
      const fine = method === "GET" && !body && Object.keys(query).every((k) => known.has(k));
      if (fine) expect(() => assertReadOnly(method, url, body)).not.toThrow();
      else expect(() => assertReadOnly(method, url, body)).toThrow(ReadOnlyViolation);
    }), { numRuns: 2_000 });
  });
  it("metodni almashtiradigan sarlavha o'tmaydi", () => {
    expect(() => assertReadOnly("GET", fill("/v1/shops"), false, ["Authorization", "accept"])).not.toThrow();
    for (const h of ["X-HTTP-Method-Override", "x-method-override", "content-type"]) expect(() => assertReadOnly("GET", fill("/v1/shops"), false, [h])).toThrow(ReadOnlyViolation);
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
      expect(() => mod.request({ hostname: "", host: "api-seller.uzum.uz", method: "POST" })).toThrow(ReadOnlyViolation);
    }
    expect(() => new http.ClientRequest({ host: "api-seller.uzum.uz", method: "POST" })).toThrow(ReadOnlyViolation);
    expect(() => http2.connect(UZUM_ORIGIN)).toThrow(ReadOnlyViolation);
  });
  it("ruxsat etilgan o'qish chiqadi va yo'naltirish taqiqlanadi", async () => {
    network.mockClear();
    await fetch(fill("/v1/shops"));
    expect(network).toHaveBeenCalledOnce();
    expect(network.mock.calls[0]![1]).toMatchObject({ redirect: "error" });
  });
  it("keyin kimdir fetch'ni almashtirsa ham to'siq qoladi", async () => {
    const before = globalThis.fetch;
    const raw = vi.fn(async () => new Response("{}"));
    globalThis.fetch = raw as unknown as typeof fetch;
    await expect(fetch(fill("/v1/shops"), { method: "POST" })).rejects.toThrow(ReadOnlyViolation);
    expect(raw).not.toHaveBeenCalled();
    globalThis.fetch = before;
    expect(globalThis.fetch).toBe(before);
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
    const low = /(?:from|import|require\(|import\()\s*["'`](?:node:)?(?:https?|http2|net|tls|dgram|child_process|worker_threads|undici|axios|got|module)["'`]|ClientRequest|getBuiltinModule|createRequire/;
    expect(all.filter((f) => low.test(f.text)).map((f) => f.p)).toEqual(["src/uzum/guard.ts"]);
    // Nomi o'zgaruvchidan olinadigan import ham bo'lmasin: uni bu test o'qiy olmaydi.
    expect(all.filter((f) => /(?:\bimport|\brequire)\(\s*[^"'\s]/.test(f.text)).map((f) => f.p)).toEqual([]);
  });
  // To'siqning o'zi (guard.ts) ham ro'yxatda: u fetch'ni o'raydi, so'rov yubormaydi.
  it("serverda tarmoqqa faqat Uzum mijozi, o'z serverimiz, ochiq statistika va sozlangan ma'lumot xizmati chiqadi, brauzer faqat o'z saytiga", () => {
    const calls = all.filter((f) => !f.p.startsWith("scripts") && /\bfetch\(|[=:,(]\s*(?:globalThis\.)?fetch\b(?!\w*\s*:)|XMLHttpRequest|WebSocket|sendBeacon/.test(f.text));
    expect(calls.filter((f) => !f.text.startsWith('"use client"')).map((f) => f.p)).toEqual(["src/collect/http.ts", "src/market/cbu.ts", "src/market/siat.ts", "src/names/groq.ts", "src/server/api.ts", "src/uzum/client.ts", "src/uzum/guard.ts", "src/watch/service.ts"]);
    // Sayt alohida tursa, faqat sozlamadagi o'z serverimizga boradi: manzil boshqa joydan kelmaydi.
    expect(calls.find((f) => f.p === "src/server/api.ts")!.text.match(/\bfetch\([^,]+,/g)).toEqual(["fetch(`${url}/api/ichki`,", "fetch(url + new URL(request.url).pathname,"]);
    // Ochiq statistika: manzili o'zgarmas, faqat o'qiladi.
    const open = calls.find((f) => f.p === "src/market/siat.ts")!.text;
    expect(open.match(/method: "\w+"/g)).toEqual(['method: "GET"']);
    expect(open.match(/transport\(`[^`]+`/g)).toEqual(["transport(`${SOURCE}/api/sdmx/${path}`"]);
    expect(all.find((f) => f.p === "src/market/pack.ts")!.text).toContain('export const SOURCE = "https://siat.stat.uz";');
    // Markaziy bank kursi: manzili o'zgarmas. Do'kon sahifalari: ro'yxatdagi manzillardan. Uzumning ochiq tovar sahifasi ham shu yerda, sotuvchi kabineti esa yo'q.
    for (const p of ["src/market/cbu.ts", "src/collect/http.ts"]) expect(calls.find((f) => f.p === p)!.text.match(/method: "\w+"/g), p).toEqual(['method: "GET"']);
    expect(calls.find((f) => f.p === "src/market/cbu.ts")!.text.match(/transport\(`[^`]+`/g)).toEqual(["transport(`${SOURCE}/all/${day}/`"]);
    expect(all.filter((f) => f.p.startsWith("src/collect") && /(?:seller|graphql)[\w.-]*uzum|\bbody:|["'`]authorization["'`]|\bauthorization:/i.test(f.text)).map((f) => f.p)).toEqual([]);
    // Mehmon cookie'si bitta joyda, faqat xotirada: bazaga ham, jurnalga ham yozilmaydi.
    expect(all.filter((f) => f.p.startsWith("src/collect") && /cookie:/i.test(f.text)).map((f) => f.p)).toEqual(["src/collect/http.ts"]);
    expect(all.filter((f) => f.p.startsWith("src/collect") && /\bjar\b/.test(f.text)).map((f) => f.p)).toEqual(["src/collect/http.ts"]);
    // Nom aniqlash xizmati: manzili o'zgarmas, faqat nomlar ketadi.
    const names = calls.find((f) => f.p === "src/names/groq.ts")!.text;
    expect(names.match(/https:\/\/[^"`]+/g)).toEqual(["https://api.groq.com/openai/v1/chat/completions"]);
    expect(names).not.toMatch(/\b(?:price|cost|seller|user_id|shop_id|narx)\b\s*[:=]/);
    // Ma'lumot xizmatidan ham faqat o'qiladi.
    expect(calls.find((f) => f.p === "src/watch/service.ts")!.text.match(/method: "\w+"/g)).toEqual(['method: "GET"']);
    for (const f of calls.filter((c) => !["src/uzum/client.ts", "src/watch/service.ts"].includes(c.p))) expect(f.text, f.p).not.toMatch(/fetch\(\s*["'`]https?:/);
  });
  it("Uzum papkasida yozishga oid birorta metod yoki amal nomi yo'q", () => {
    const write = /["'`](POST|PUT|PATCH|DELETE)["'`]|sendPriceData|\/confirm|\/cancel/;
    expect(all.filter((f) => f.p.startsWith("src/uzum") && write.test(f.text)).map((f) => f.p)).toEqual([]);
  });
});
