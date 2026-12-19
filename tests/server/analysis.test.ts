import { describe, expect, it } from "vitest";
import { briefs, context, GROUPS, MODULE_IDS, MODULES, run, type Context, type NearOffer } from "@/analysis";
import { arrange, LOOK_KEYS, lookFrom, lookTo, raw, show, VIEW_PATH } from "@/analysis/arrange";
import { METRIC_IDS } from "@/analysis/metrics";
import { around, raise } from "@/analysis/shared";
import { maxCost } from "@/core/calc";
import { DUTIES, landed } from "@/core/landed";
import { openDb } from "@/db";
import { createLocalUser, ownerRepo, VIEWS_MAX, type Product } from "@/db/repo";
import { testContext } from "../fixtures/shop";
import { SNAPSHOT } from "@/market";
import { RATES } from "@/market/cbu";
import { sheet } from "@/server/csv";
import type { OfferView } from "@/server/offers";
import { readXlsx } from "@/server/xlsx";
import { xlsx } from "@/server/xlsx-write";
import { SOURCES } from "@/sources/registry";

const now = new Date("2026-12-19T09:00:00Z");
const demo = (params: Record<string, string> = {}) => testContext("uz", SNAPSHOT, RATES, params, now);
const again = (c: Context, p: Partial<Context>) => { const { view: _, ...rest } = { ...c, ...p }; return context(rest); };
const offer = (o: Partial<OfferView>): OfferView => ({ id: 1, shop: "Olcha", title: "x", url: "https://olcha.uz/x", price: 1, inStock: true, seen_at: now.toISOString(), score: 95, same: true, odd: false, watched: false, ...o });

describe("tahlil ro'yxati", () => {
  it("har modul bitta guruhda turadi, raqami takrorlanmaydi", () => {
    expect(MODULES.map((m) => m.id).sort()).toEqual([...MODULE_IDS].sort());
    expect(Object.values(GROUPS).flat().sort()).toEqual([...MODULE_IDS].sort());
  });
  it.each(["uz", "uzc", "ru"] as const)("har natijada javob, manba, vaqt va taxmin bor: %s", (lang) => {
    const known = new Set(SOURCES.map((s) => s.id));
    for (const m of MODULES) {
      const r = m.run(testContext(lang, SNAPSHOT, RATES, {}, now));
      expect(r.headline, m.id).toMatch(/\S/);
      expect(r.headline, m.id).not.toMatch(/\{|undefined|NaN/);
      expect(r.rows.length > 0 || r.empty !== null, m.id).toBe(true);
      expect(r.sources.filter((s) => !known.has(s)), m.id).toEqual([]);
      if (r.rows.length > 0) { expect(r.sources.length, m.id).toBeGreaterThan(0); expect(r.asOf, m.id).not.toBeNull(); expect(r.assumptions.length, m.id).toBeGreaterThan(0); }
      for (const x of r.rows) expect(Object.keys(x.cells).filter((k) => !r.columns.includes(k as never)), `${m.id} ${x.id}`).toEqual([]);
      expect(new Set(r.rows.map((x) => x.id)).size, m.id).toBe(r.rows.length);
    }
  });
  it("bo'sh do'konda hech bir modul yiqilmaydi va son o'ylab topmaydi", () => {
    const c = again(demo(), { products: [], rivals: [], changes: [], sales: [], read: [] });
    for (const b of briefs(c)) { expect(b.impact, b.id).toBeNull(); expect(b.headline, b.id).toMatch(/\S/); }
  });
});

describe("bozordagi o'rni", () => {
  const c = demo();
  const p = c.products[0]!;
  it("eskirgan, tugagan, shubhali va aynan shu bo'lmagan takliflar kirmaydi, bitta do'kondan bitta narx", () => {
    const list = [offer({ price: 90_000 }), offer({ price: 85_000, url: "b" }), offer({ shop: "Asaxiy", price: 95_000 }), offer({ shop: "a", price: 1, odd: true }), offer({ shop: "b", price: 2, same: false }), offer({ shop: "d", price: 3, inStock: false }), offer({ shop: "e", price: 4, seen_at: "2026-12-10T00:00:00Z" })];
    const a = around(again(c, { rivals: [], offers: () => list }), p)!;
    expect(a).toMatchObject({ count: 2, low: 85_000, mid: 90_000, high: 95_000, cheaper: p.price > 85_000 ? 1 : 0, from: ["olcha", "asaxiy"] });
  });
  it("toq va juft sonda o'rtadagi narx", () => {
    const at = (prices: number[]) => around(again(c, { rivals: [], offers: () => prices.map((price, i) => offer({ shop: `d${i}`, price })) }), p)!.mid;
    expect(at([10_000, 900_000, 20_000])).toBe(20_000);
    expect(at([10_000, 20_000])).toBe(15_000);
  });
  it("qimmat tovarlar soni jadvaldagi plyus farqlar soniga teng", () => {
    const r = run("orin", c);
    const dear = r.rows.filter((x) => (x.cells.gap as number) > 0).length;
    expect(r.headline).toContain(String(dear));
    expect(r.rows.filter((x) => x.tone === "attention")).toHaveLength(dear);
  });
});

describe("chegara holatlari", () => {
  const c = demo();
  const own = c.products.find((x) => x.price === 100_000) ?? c.products.find((x) => x.cost !== null)!;
  const rival = (id: number, o: Partial<Context["rivals"][number]>) => ({ ...c.rivals[0]!, id, product_id: own.id, seller: null, url: null, title: "Raqobatchi", in_stock: 1, prev: null, changed_at: null, seen_at: now.toISOString(), ...o });
  it("nomsiz raqobatchilar qo'shilib ketmaydi, bitta do'kon ikki marta sanalmaydi", () => {
    const three = again(c, { rivals: [80_000, 120_000, 130_000].map((price, i) => rival(900 + i, { price })), offers: () => [] });
    expect(around(three, own)).toMatchObject({ count: 3, mid: 120_000 });
    const social = again(c, { rivals: [80_000, 130_000].map((price, i) => rival(900 + i, { price, title: "instagram.com", url: `https://instagram.com/p/${i}` })), offers: () => [] });
    expect(around(social, own)).toMatchObject({ count: 2, mid: 105_000 });
    const twice = again(c, { rivals: [rival(900, { price: 90_000, title: "olcha.uz", url: "https://olcha.uz/ru/product/view/a" })], offers: () => [offer({ price: 95_000 })] });
    expect(around(twice, own)).toMatchObject({ count: 1, low: 90_000 });
  });
  it("tannarxi yo'q do'konda ombordagi pul nol deb yozilmaydi va chegara haqida xulosa yo'q", () => {
    const bare = again(c, { products: c.products.map((p) => ({ ...p, cost: null, uzum_cost: null, stock: 50, sold30: 0 })) });
    expect(run("qoldiq", bare)).toMatchObject({ confidence: "medium", headline: expect.not.stringMatching(/so.m|mos/) });
    expect(run("qoldiq", again(c, { products: c.products.map((p) => ({ ...p, stock: 50, sold30: null })) })).headline).not.toMatch(/mos/);
    expect(run("xarid", again(bare, { offers: () => [offer({ price: 90_000 })] })).headline).toBe(c.t("an.xarid.nocost"));
  });
  it("sotuvda yo'q yoki eskirgan raqobatchi xavf summasiga kirmaydi", () => {
    const fell = { price: Math.round(own.price * 0.9), prev: own.price * 2, changed_at: new Date(now.getTime() - 86_400_000).toISOString() };
    const risk = (o: object) => run("ozgarish", again(c, { rivals: [rival(900, { ...fell, ...o })] })).rows[0]!.tone;
    expect([risk({}), risk({ in_stock: 0 }), risk({ seen_at: new Date(now.getTime() - 9 * 86_400_000).toISOString() })]).toEqual(["attention", null, null]);
  });
  it("muddati o'tgan aksiya taklif deb ko'rsatilmaydi", () => {
    const at = (promo_until: string) => run("aksiya", again(c, { products: c.products.map((p) => ({ ...p, promo_price: 1_000, promo_until })) }));
    expect(at("2026-12-01T00:00:00Z").headline).toBe(c.t("an.aksiya.no"));
    expect(at("2026-12-25T00:00:00Z").headline).not.toBe(c.t("an.aksiya.no"));
  });
  it("tahlildagi zarar soni bosh sahifadagiga teng", () => {
    const groups = new Set(c.view.items.filter((i) => i.state === "loss").map((i) => i.group)).size;
    expect(run("foyda", c).headline).toMatch(new RegExp(`^${groups} `));
  });
});

describe("ta'sir oralig'i", () => {
  it("pastki chegara: foydali tovarda sotuv 30 foiz kamayadi, zararlida faqat zarar to'xtaydi, u manfiy ham bo'lishi mumkin", () => {
    expect(raise([{ now: -5_000, then: 10_000, sold: 10 }])).toEqual({ kind: "gain", low: 50_000, high: 150_000 });
    expect(raise([{ now: 10_000, then: 11_000, sold: 10 }])).toEqual({ kind: "gain", low: -23_000, high: 10_000 });
    expect(raise([{ now: 1, then: 2, sold: null }])).toBeNull();
  });
});

describe("xarid chegarasi", () => {
  it("chegara aynan o'rtadagi narx va sozlamadagi foydadan chiqadi", () => {
    const c = demo();
    const r = run("xarid", c);
    const x = r.rows.find((y) => y.cells.maxcost !== null)!;
    const p = c.products.find((y) => y.id === x.product)!;
    const i = c.view.items.find((y) => y.id === p.id)!;
    expect(i.result).not.toBeNull();
    expect(x.cells.room).toBe((x.cells.maxcost as number) - (x.cells.cost as number));
    expect(maxCost({ commission: 0, logistics: 0, ads: 0, tax: 0, returns: 0, returnCost: 0, unsellable: 0, payoutFee: 0, other: 0, capitalMonthly: 0, capitalDays: 0 }, 100_000, 2_000)).toBe(80_000);
  });
});

describe("chetdan olib kelish", () => {
  const duty = (id: string) => DUTIES.find((d) => d.id === id)!;
  const base = { rate: 1_000, usd: 10_000, price: 100, freight: 10_000, count: 1_000, kg: 100, duty: duty("phone"), proof: true, local: 0 };
  it("boj yo'l puli bilan birga olinadi, QQS bojning ustidan", () => {
    const r = landed(base)!;
    expect(r.parts).toEqual({ goods: 100_000_000, freight: 10_000_000, duty: 5_500_000, vat: 13_860_000, fee: 660_000, local: 0 });
    expect(r.total).toBe(130_020_000);
    expect(r.each).toBe(130_020);
  });
  it("eng kam boj, hujjatsiz ikki barobar, rasmiylashtirish pog'onasi", () => {
    expect(landed({ ...base, price: 1, freight: 0, duty: duty("shoes") })!.parts.duty).toBe(30_000_000);
    expect(landed({ ...base, proof: false })!.parts.duty).toBe(11_000_000);
    expect(landed({ ...base, price: 100, freight: 0 })!.parts.fee).toBe(440_000);
  });
  it("og'irlik kerak bo'lsa va yozilmasa, taxmin qilmaydi", () => {
    expect(landed({ ...base, duty: duty("cosmetics"), kg: 0 })).toBeNull();
    for (const bad of [{ count: 0 }, { count: 1.5 }, { price: -1 }, { rate: Number.NaN }, { freight: -1 }, { price: 1e12 }]) expect(landed({ ...base, ...bad })).toBeNull();
  });
  it("manzildagi qiymatlardan o'qiydi, jami qismlar yig'indisiga teng", () => {
    const r = run("import", demo({ val: "CNY", narx: "45,5", soni: "200", yol: "900", tur: "shirt" }));
    const sums = r.rows.map((x) => x.cells.sum as number);
    expect(sums.slice(0, -1).reduce((a, b) => a + b, 0)).toBe(sums.at(-1));
    expect(run("import", demo({ narx: "abc", soni: "5" })).rows).toEqual([]);
    expect(run("import", demo({ narx: "5", soni: "9", tur: "cosmetics" })).empty).toMatch(/Og/);
  });
});

describe("yangi tovarlar", () => {
  const near = (o: Partial<NearOffer>): NearOffer => ({ id: 1, source: "olcha", title: "JBL Flip 7", url: "https://olcha.uz/a", price: 1_500_000, seen_at: now.toISOString(), ...o });
  const own = (title: string): Product => ({ ...demo().products[0]!, title, variant: null });
  it("faqat kamida ikki do'konda turgan va sizda yo'q tovar", () => {
    const c = again(demo(), { products: [own("JBL Go 4 kolonka")], near: () => [near({}), near({ id: 2, source: "asaxiy", price: 1_400_000, title: "JBL Flip 7 Black" }), near({ id: 3, title: "JBL Go 4" }), near({ id: 4, source: "asaxiy", title: "JBL Go 4" }), near({ id: 5, title: "JBL Charge 6" })] });
    const r = run("yangi", c);
    expect(r.rows.map((x) => [x.id, x.cells.shops, x.cells.low, x.cells.high])).toEqual([["2", 2, 1_400_000, 1_500_000]]);
    expect(r.confidence).toBe("low");
  });
  it("brendi noma'lum do'konda qidirmaydi", () => {
    expect(run("yangi", again(demo(), { near: () => { throw new Error("chaqirilmasin"); }, products: [own("Choyshab to'plami")] })).rows).toEqual([]);
  });
});

describe("hafta kunlari", () => {
  it("ma'lumot kam bo'lsa xulosa yo'q, yetarli bo'lsa o'rtacha to'g'ri", () => {
    const c = demo();
    expect(run("hafta", again(c, { read: c.read.slice(-20) })).rows).toEqual([]);
    const r = run("hafta", c);
    expect(r.rows).toHaveLength(7);
    expect(r.rows.reduce((s, x) => s + (x.cells.sample as number), 0)).toBe(c.read.length);
  });
});

describe("pulni yechish", () => {
  it("to'lov sozlamadagi yo'ldan olinadi va oylik foizga aylanadi", () => {
    const c = demo();
    expect(run("pul", c).impact).toBeNull();
    const r = run("pul", again(c, { user: { ...c.user, payout: "weekly" } }));
    const week = r.rows.find((x) => x.id === "weekly")!;
    expect(week.cells.monthly).toBe(860);
    expect(r.impact).toMatchObject({ kind: "cost" });
    expect(Math.abs(r.impact!.high - (week.cells.fee30 as number))).toBeLessThanOrEqual(500);
  });
});

describe("jadval ko'rinishi", () => {
  const r = run("foyda", demo());
  it("manzilga yozilib, o'sha holatda qaytib o'qiladi; begona qiymat olinmaydi", () => {
    const look = { q: "termos", sort: { key: "profit" as const, up: true }, tone: "loss" as const, pick: ["1", "2"] };
    expect(lookFrom(Object.fromEntries(lookTo(look)))).toEqual(look);
    expect(lookFrom({ s: "constructor.up", h: "<b>", t: "1,../x,2" })).toEqual({ q: "", sort: null, tone: null, pick: ["1", "2"] });
    expect(LOOK_KEYS).toEqual(["q", "s", "h", "t"]);
  });
  it("saralash, qidiruv, tanlash; noma'lum qiymat doim oxirida", () => {
    const up = arrange(r.rows, { q: "", sort: { key: "profit", up: true }, tone: null, pick: [] }).map((x) => x.cells.profit as number);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    const rows = [{ ...r.rows[0]!, id: "a", cells: { profit: null } }, { ...r.rows[0]!, id: "b", cells: { profit: 5 } }];
    for (const way of [true, false]) expect(arrange(rows, { q: "", sort: { key: "profit", up: way }, tone: null, pick: [] }).map((x) => x.id)).toEqual(["b", "a"]);
    expect(arrange(r.rows, { q: "TERMOS", sort: null, tone: null, pick: [] }).every((x) => /termos/i.test(x.title))).toBe(true);
    expect(arrange(r.rows, { q: "", sort: null, tone: null, pick: [r.rows[1]!.id] })).toHaveLength(1);
  });
  it("ekran va fayl bitta sonni beradi", () => {
    const t = demo().t;
    expect([show(t, "gap", 1_250), show(t, "margin", -300), show(t, "times", 15), show(t, "price", null)]).toEqual(["+12,5%", "\u22123%", "1,5", null]);
    expect([raw(t, "gap", 1_250), raw(t, "times", 15), raw(t, "price", 5_000)]).toEqual([12.5, 1.5, 5_000]);
  });
  it("lug'atda hamma ustun bor", () => {
    expect(MODULES.flatMap((m) => m.run(demo()).columns).filter((x) => !METRIC_IDS.includes(x))).toEqual([]);
  });
});

describe("fayllar", () => {
  it("Excel fayli qaytib o'qiladi, formula matn bo'lib qoladi", () => {
    const file = xlsx([{ name: "A/B", rows: [["Nomi", "Narx"], ['=HYPERLINK("x")', 12.5], ["O\u02BBzbek <b> & \u0007", null]] }, { name: "Ikki", rows: [["x"]] }]);
    const rows = readXlsx(file)!;
    expect(rows[0]).toEqual(["Nomi", "Narx"]);
    expect(rows[1]).toEqual(['=HYPERLINK("x")', "12.5"]);
    expect(rows[2]![0]).toBe("O\u02BBzbek <b> & ");
    expect(file.toString("latin1")).not.toContain("<f>");
  });
  it("CSV da formula boshlanishi yopiladi", () => {
    expect(sheet([["=1+1", 5]])).toContain(`"'=1+1";5`);
  });
});

describe("saqlangan ko'rinishlar", () => {
  it("faqat tahlil sahifasining manzili qabul qilinadi", () => {
    for (const ok of ["/tahlil/orin", "/tahlil/eski-narx?q=a%20b&s=gap.down&t=1,2"]) expect(VIEW_PATH.test(ok), ok).toBe(true);
    for (const bad of ["//evil.uz", "/tahlil/../sozlamalar", "https://x.uz/tahlil/orin", "/tahlil/orin?x=<script>", "/tahlil/orin#x", "/tahlil/orin\n"]) expect(VIEW_PATH.test(bad), bad).toBe(false);
  });
  it("har kim o'zinikini ko'radi va o'chiradi, soni chegarali, bir manzil ikki marta yozilmaydi", () => {
    const db = openDb(":memory:");
    const [a, b] = [createLocalUser(db), createLocalUser(db)].map((id) => ownerRepo(db, id)) as [ReturnType<typeof ownerRepo>, ReturnType<typeof ownerRepo>];
    expect(a.saveView("Bir", "/tahlil/orin") && a.saveView("Ikki", "/tahlil/orin")).toBe(true);
    expect(a.views().map((v) => v.name)).toEqual(["Ikki"]);
    expect(b.views()).toEqual([]);
    expect(b.dropView(a.views()[0]!.id)).toBe(false);
    for (let i = 1; i < VIEWS_MAX; i++) expect(a.saveView("x", `/tahlil/orin?q=${i}`)).toBe(true);
    expect(a.saveView("x", "/tahlil/foyda")).toBe(false);
    expect(a.dropView(a.views()[0]!.id)).toBe(true);
  });
});
