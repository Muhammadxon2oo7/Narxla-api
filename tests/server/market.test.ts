import { afterEach, describe, expect, it, vi } from "vitest";
import { openDb } from "@/db";
import { testShop } from "../fixtures/shop";
import { change, GOODS, marketOf, newer, refreshMarket, SNAPSHOT, storedMarket, storePrice, typeChange, type MarketPack } from "@/market";
import { marketCode, USED_CODES } from "@/market/map";
import { parseTable, readMarket } from "@/market/siat";
import { marketTypes, productMarket } from "@/server/market-view";
import { categories } from "@/tariffs";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
/** Saqlangan nusxadan manba shaklidagi javob yasaydi. */
const raw = (kind: "index" | "store", shift = 1) => Object.entries(SNAPSHOT[kind].rows).map(([code, r]) => ({ code, name_uz: r.uz, name_ru: r.ru, data: SNAPSHOT[kind].months.map((m, i) => ({ [m.replace("-", "-M")]: r.v[i] === null ? 0 : r.v[i]! * shift })) }));
const server = (o: { updated?: string; index?: unknown; status?: number } = {}) => {
  const asked: string[] = [];
  return {
    asked,
    transport: async (url: string, init: RequestInit) => {
      asked.push(`${init.method} ${url}`);
      if (o.status) return reply({}, o.status);
      if (!url.endsWith("/table/")) return reply({ id: 1, updated_xlsx: `${o.updated ?? "2027-01-06"}T10:00:00` });
      return reply(url.includes("4585") ? (o.index ?? raw("index")) : raw("store", 1.1));
    },
  };
};

describe("ochiq statistika", () => {
  it("bog'langan hamma kod nusxada bor va har tilda nomi chiqadi", () => {
    expect(USED_CODES.items.filter((c) => !typeChange(SNAPSHOT, c, "uz"))).toEqual([]);
    for (const lang of ["uz", "uzc", "ru"] as const) expect(USED_CODES.stores.filter((k) => !storePrice(SNAPSHOT, k, lang)?.name)).toEqual([]);
    expect(categories().filter((c) => marketCode(c.path)).length).toBeGreaterThan(500);
  });
  it("12 oylik o'zgarish oylar ko'paytmasi; bitta oyi yo'q bo'lsa, o'zimiz to'ldirmaymiz", () => {
    const row = (v: (number | null)[]) => ({ uz: "a", ru: "a", v });
    expect(change(row([100, 110, 110]), 2)).toBe(2_100);
    expect(change(row([110, 90]), 2)).toBe(-100);
    expect(change(row([null, 101, 101]), 3)).toBeNull();
    expect(change(row([101]), 2)).toBeNull();
    expect(change(undefined, 1)).toBeNull();
  });
  it("javob shakli buzuq, qiymati aqlga sig'mas yoki kodi yo'qolgan bo'lsa, qabul qilinmaydi", () => {
    expect(parseTable("index", raw("index"), "2026-12-05").rows[GOODS]!.v).toEqual(SNAPSHOT.index.rows[GOODS]!.v);
    const one = (f: (r: ReturnType<typeof raw>[number]) => object) => raw("index").map((r) => (r.code === GOODS ? f(r) : r));
    expect(() => parseTable("index", {}, "x")).toThrow();
    expect(() => parseTable("index", one((r) => ({ ...r, code: "9.9" })), "x")).toThrow(/kodlar/);
    expect(() => parseTable("index", one((r) => ({ ...r, data: [{ "2026-M11": 5_000 }] })), "x")).toThrow(/chegara/);
    expect(() => parseTable("index", raw("index").map((r) => ({ ...r, data: r.data.slice(-3) })), "x")).toThrow(/oylar/);
  });
  it("yangilanmagan bo'lsa katta jadval yuklanmaydi, faqat GET va faqat bitta manzil", async () => {
    const same = server({ updated: "2026-01-01" });
    expect(await readMarket(SNAPSHOT, "2026-12-20", same.transport)).toEqual({ ...SNAPSHOT, checkedOn: "2026-12-20" });
    expect(same.asked).toEqual(["GET https://siat.stat.uz/api/sdmx/4585/", "GET https://siat.stat.uz/api/sdmx/1329/"]);
    const fresh = server();
    expect((await readMarket(SNAPSHOT, "2027-01-07", fresh.transport)).store.updatedOn).toBe("2027-01-06");
    expect(fresh.asked).toHaveLength(4);
  });
  it("kuniga bir marta so'raydi; manba yiqilsa yoki buzuq javob bersa, oldingi nusxa qoladi", async () => {
    const db = openDb(":memory:");
    const down = server({ status: 503 });
    expect(await refreshMarket(db, new Date("2026-12-20T05:00:00Z"), down.transport)).toBe(false);
    expect(await refreshMarket(db, new Date("2026-12-20T09:00:00Z"), down.transport)).toBe(false);
    expect(down.asked).toHaveLength(1);
    expect(storedMarket(db)).toBe(SNAPSHOT);
    expect(await refreshMarket(db, new Date("2026-12-21T06:00:00Z"), server({ index: [] }).transport)).toBe(false);
    expect(storedMarket(db)).toBe(SNAPSHOT);
    expect(await refreshMarket(db, new Date("2026-12-22T07:00:00Z"), server().transport)).toBe(true);
    const beef = (p: MarketPack) => storePrice(p, 17, "uz")!.price;
    expect(beef(storedMarket(db))).toBeGreaterThan(beef(SNAPSHOT));
    expect(newer(storedMarket(db), SNAPSHOT)).not.toBe(SNAPSHOT);
  });
  it("tovar turi toifadan yoki bitta ma'noli nomidan topiladi, topilmasa umumiy o'zgarish qoladi", () => {
    const own = { category_id: null, category_name: null, marketplace: "uzum" };
    expect(marketOf({ ...own, category_id: 12147 }).code?.item).toBe("02.29");
    expect(marketOf({ ...own, category_name: "Хеч качон бўлмаган тур" })).toEqual({ code: null, group: GOODS });
    const demo = testShop(new Date("2026-12-19T10:00:00Z"));
    const views = demo.products.map((p) => productMarket(SNAPSHOT, p, "uz"));
    expect(views.filter((v) => v.type).length).toBeGreaterThan(7);
    expect(views.every((v) => v.all)).toBe(true);
    const types = marketTypes(SNAPSHOT, demo.products, "ru")!;
    expect(types.types.find((x) => x.code === "02.52")).toMatchObject({ name: "Платья женские", count: 1 });
    expect(marketTypes(SNAPSHOT, [], "uz")).toBeNull();
  });
});

describe("sayt alohida turganda", () => {
  afterEach(() => { vi.resetModules(); vi.doUnmock("@/server/api"); delete (globalThis as { __narxlaMarket?: unknown }).__narxlaMarket; });
  const load = async (market: () => Promise<MarketPack | null>) => {
    vi.doMock("@/server/api", () => ({ api: { market } }));
    return (await import("@/server/market")).currentMarket;
  };
  it("serverdan soatiga bir marta so'raydi, javob bo'lmasa o'zidagi nusxani beradi", async () => {
    const later = { ...SNAPSHOT, checkedOn: "2027-01-01" };
    const market = vi.fn<() => Promise<MarketPack | null>>().mockRejectedValueOnce(new Error("yo'q")).mockResolvedValue(later);
    const current = await load(market);
    expect((await current(0)).checkedOn).toBe(SNAPSHOT.checkedOn);
    expect((await current(1_000)).checkedOn).toBe(SNAPSHOT.checkedOn);
    expect(market).toHaveBeenCalledTimes(1);
    expect(await current(3_700_000)).toBe(later);
  });
});
