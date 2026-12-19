import { describe, expect, it, vi } from "vitest";
import { createUzumReader, DAY_CAP, newLane, UzumError } from "@/uzum/client";
import { litresIn, percentToBp, promoOf, saleFacts } from "@/uzum/facts";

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
  const reader = createUzumReader(KEY, { transport, lane: newLane(), minGapMs: 400, sleep: async (ms) => void sleeps.push(ms) });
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
  it("bir kalitdagi hamma do'kon bitta navbatda: sekundiga bittadan ko'p so'rov ketmaydi", async () => {
    const lane = newLane();
    const sleeps: number[] = [];
    const make = () => createUzumReader(KEY, { lane, sleep: async (ms) => void sleeps.push(ms), transport: async () => json([]) });
    await Promise.all([make().shops(), make().shops(), make().shops()]);
    expect(sleeps).toEqual([1_000, 1_000]);
  });
  it("kunlik chegaramizga yetsa, ertagacha so'ramaydi", async () => {
    const lane = newLane();
    let clock = 10 * 86_400_000;
    const transport = vi.fn(async () => json([]));
    const reader = createUzumReader(KEY, { lane, transport, sleep: async () => {}, now: () => clock });
    for (let i = 0; i < DAY_CAP; i++) await reader.shops();
    await expect(reader.shops()).rejects.toMatchObject({ kind: "rate_limited" });
    expect(transport).toHaveBeenCalledTimes(DAY_CAP);
    clock += 86_400_000;
    await expect(reader.shops()).resolves.toEqual([]);
  });
  it("Uzum cheklasa, shu kalitning boshqa do'konlari ham bir soat jim turadi", async () => {
    const lane = newLane();
    let clock = 5 * 86_400_000;
    const transport = vi.fn(async () => json({}, 429, { "x-ratelimit-remaining-per-day": "0" }));
    const make = () => createUzumReader(KEY, { lane, transport, sleep: async () => {}, now: () => clock });
    for (let i = 0; i < 3; i++) await expect(make().shops()).rejects.toMatchObject({ kind: "rate_limited" });
    expect(transport).toHaveBeenCalledOnce();
    clock += 3_600_001;
    await expect(make().shops()).rejects.toBeInstanceOf(UzumError);
    expect(transport).toHaveBeenCalledTimes(2);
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
  const s = (o: object) => saleFacts({ skuId: 1, amount: 1, amountReturns: 0, sellPrice: 100_000, commission: 25_500, logisticDeliveryFee: 6_000, purchasePrice: 60_000, ...o });
  it("bitta sotuv", () => expect(s({})).toEqual({ sold: 1, returned: 0, price: 100_000, commission: 2_550, logistics: 6_000, cost: 60_000 }));
  it("bir necha dona: hamma summa qatorning jami, bittasiga bo'linadi", () =>
    expect(s({ amount: 2, sellPrice: 200_000, commission: 51_000, logisticDeliveryFee: 12_000, purchasePrice: 120_000 })).toEqual({ sold: 2, returned: 0, price: 100_000, commission: 2_550, logistics: 6_000, cost: 60_000 }));
  it("har xil narxda sotilgan bo'lsa, narx noma'lum, foiz esa aniq", () => expect(s({ amount: 3, sellPrice: 290_000, commission: 73_950 })).toMatchObject({ price: null, commission: 2_550 }));
  it("soni nol qator hech narsa bermaydi", () => expect(s({ amount: 0, sellPrice: 0, commission: 0, logisticDeliveryFee: 0, purchasePrice: 0 })).toEqual({ sold: 0, returned: 0, price: null, commission: null, logistics: null, cost: null }));
  it("aql bovar qilmas foiz olinmaydi", () => expect(s({ commission: 80_000 }).commission).toBeNull());
  it("qadoq hajmi millimetrdan litrga yuqoriga, o'lchamsiz tovar nol", () => {
    expect(litresIn({ length: 250, width: 180, height: 100 })).toBe(5);
    expect(litresIn({ length: 10, width: 11, height: 10 })).toBe(1);
    expect(litresIn({ length: 0, width: 180, height: null })).toBe(0);
    expect(litresIn(null)).toBeNull();
  });
  it("aksiya: tugagani tashlanadi, qatnashayotgani narxsiz ham qoladi", () => {
    const now = new Date("2026-12-19T00:00:00Z");
    const offer = (o: object) => promoOf({ specialOffer: { inOffer: false, mechanicPrice: 89_000, endDate: now.getTime() + 1_000, promoName: "Hafta", ...o } }, now);
    expect(offer({})).toMatchObject({ price: 89_000, joined: false, name: "Hafta" });
    expect(offer({ endDate: now.getTime() - 1 })).toBeNull();
    expect(offer({ mechanicPrice: null })).toBeNull();
    expect(offer({ mechanicPrice: null, inOffer: true })).toMatchObject({ price: null, joined: true });
    expect(promoOf({ specialOffer: null }, now)).toBeNull();
  });
  it("foizga o'xshamagan qiymat ishlatilmaydi", () => {
    expect(percentToBp(25.5)).toBe(2_550);
    for (const v of [null, 0, 0.255, 25_500, Number.NaN]) expect(percentToBp(v)).toBeNull();
  });
});
