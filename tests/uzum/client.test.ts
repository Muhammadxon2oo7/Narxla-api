import { describe, expect, it, vi } from "vitest";
import { createUzumReader, UzumError } from "@/uzum/client";
import { percentToBp, saleFacts } from "@/uzum/facts";

const KEY = "maxfiy-sinov-kaliti";
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const sku = (skuId: number, extra = {}) => ({ skuId, skuTitle: "S", price: 119_000, commission: 25.5, quantityActive: 4, ...extra });

function setup(...replies: (Response | Error)[]) {
  const calls: URL[] = [];
  const sleeps: number[] = [];
  const transport = vi.fn(async (url: URL) => {
    calls.push(url);
    const r = replies.shift();
    if (!r) throw new Error("kutilmagan so'rov");
    if (r instanceof Error) throw r;
    return r;
  });
  const reader = createUzumReader(KEY, { transport, sleep: async (ms) => void sleeps.push(ms) });
  return { reader, calls, sleeps, transport };
}

describe("Uzum o'qish mijozi", () => {
  it("tashqariga faqat uchta o'qish amalini beradi", () => {
    const { reader } = setup();
    expect(Object.keys(reader).sort()).toEqual(["products", "sales", "shops"]);
    expect(Object.isFrozen(reader)).toBe(true);
  });
  it("sahifalarni oxirigacha o'qiydi", async () => {
    const page = (from: number, n: number) => ({ productList: Array.from({ length: n }, (_, i) => ({ productId: from + i, title: "T", skuList: [sku(from + i)] })), totalProductsAmount: 63 });
    const { reader, calls } = setup(json(page(1, 50)), json(page(51, 13)));
    expect(await reader.products(77)).toHaveLength(63);
    expect(calls.map((u) => u.searchParams.get("page"))).toEqual(["0", "1"]);
  });
  it("ortiqcha va shaxsiy maydonlarni tashlab yuboradi", async () => {
    const { reader } = setup(json({ orderItems: [{ productId: 1, items: [{ skuId: 5, amount: 2, customerName: "Ism", phone: "+998" }] }], totalElements: 1 }));
    const out = await reader.sales(77, new Date(0), new Date(1));
    expect(JSON.stringify(out)).not.toMatch(/Ism|998/);
    expect(out[0]).toMatchObject({ skuId: 5, amount: 2, commission: null });
  });
  it("kalit noto'g'ri bo'lsa qayta urinmaydi", async () => {
    for (const status of [401, 403]) {
      const { reader, transport } = setup(json({}, status));
      await expect(reader.shops()).rejects.toMatchObject({ kind: "bad_key" });
      expect(transport).toHaveBeenCalledOnce();
    }
  });
  it("429 da Uzum aytgan vaqtni kutadi", async () => {
    const { reader, sleeps } = setup(json({}, 429, { "retry-after": "7" }), json([{ id: 1, name: "D" }]));
    expect(await reader.shops()).toEqual([{ id: 1, name: "D" }]);
    expect(sleeps[0]).toBeGreaterThanOrEqual(7_000);
  });
  it("kunlik limit tugasa, shu zahoti to'xtaydi", async () => {
    const { reader, transport } = setup(json({}, 429, { "x-ratelimit-remaining-per-day": "0" }));
    await expect(reader.shops()).rejects.toMatchObject({ kind: "rate_limited", retryAfterMs: null });
    expect(transport).toHaveBeenCalledOnce();
  });
  it("uzilishda tobora uzoqroq kutib, 4 martadan keyin taslim bo'ladi", async () => {
    const { reader, sleeps, transport } = setup(json({}, 502), new Error("ECONNRESET"), json({}, 500), json({}, 503));
    await expect(reader.shops()).rejects.toMatchObject({ kind: "unavailable" });
    expect(transport).toHaveBeenCalledTimes(4);
    const waits = sleeps.filter((s) => s >= 1_000);
    expect(waits[0]! < waits[1]! && waits[1]! < waits[2]!).toBe(true);
  });
  it("javob shakli o'zgarsa, jim o'tib ketmaydi", async () => {
    for (const body of [{ shops: [] }, [{ id: "bir" }], null]) {
      const { reader } = setup(json(body));
      await expect(reader.shops()).rejects.toMatchObject({ kind: "changed" });
    }
    const { reader } = setup(new Response("<html>"));
    await expect(reader.shops()).rejects.toMatchObject({ kind: "changed" });
  });
  it("xatoda kalit ko'rinmaydi", async () => {
    const { reader } = setup(...Array.from({ length: 4 }, () => new Error(`Authorization: ${KEY}`)));
    const e = await reader.shops().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(UzumError);
    expect(`${(e as Error).stack}${JSON.stringify(e)}${String((e as Error).cause)}`).not.toContain(KEY);
  });
  it("so'rovlar bir vaqtda emas, navbat bilan ketadi", async () => {
    let active = 0;
    let peak = 0;
    const reader = createUzumReader(KEY, {
      sleep: async () => {},
      transport: async () => {
        peak = Math.max(peak, ++active);
        await new Promise((r) => setTimeout(r, 2));
        active--;
        return json([]);
      },
    });
    await Promise.all([reader.shops(), reader.shops(), reader.shops()]);
    expect(peak).toBe(1);
  });
});

describe("sotuv hisobotidan haqiqiy xarajat", () => {
  const s = (o: object) => saleFacts({ skuId: 1, amount: 1, amountReturns: 0, sellPrice: 100_000, commission: 25_500, logisticDeliveryFee: 6_000, sellerProfit: 68_500, ...o });
  it("bitta sotuv", () => expect(s({})).toEqual({ sold: 1, returned: 0, price: 100_000, commission: 2_550, logistics: 6_000 }));
  it("bir necha dona narxi faqat hisob to'g'ri chiqsa olinadi", () => {
    expect(s({ amount: 3, commission: 76_500, logisticDeliveryFee: 18_000, sellerProfit: 205_500 }).price).toBe(100_000);
    expect(s({ amount: 3 }).price).toBeNull();
  });
  it("summalar jami kelsa", () =>
    expect(s({ amount: 3, commission: 76_500, logisticDeliveryFee: 18_000, sellerProfit: 205_500 })).toMatchObject({ commission: 2_550, logistics: 6_000 }));
  it("summalar donaga kelsa", () => expect(s({ amount: 3 })).toMatchObject({ sold: 3, commission: 2_550, logistics: 6_000 }));
  it("tenglik chiqmasa, taxmin qilmaydi", () => expect(s({ sellerProfit: 10_000 })).toMatchObject({ commission: null, logistics: null }));
  it("foizga o'xshamagan qiymat ishlatilmaydi", () => {
    expect(percentToBp(25.5)).toBe(2_550);
    for (const v of [null, 0, 0.255, 25_500, Number.NaN]) expect(percentToBp(v)).toBeNull();
  });
});
