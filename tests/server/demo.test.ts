import { describe, expect, it } from "vitest";
import prices from "../../data/demo/narxlar-2026-12-19.json";
import alike from "../../data/demo/oxshash.json";
import more from "../../data/demo/qoshimcha-2026-12-19.json";
import { likeness, SAME } from "@/core/same";
import { DEMO_AT, demoAlerts, demoAt, demoShop, setLive } from "@/demo";
import { run } from "@/analysis";
import { demoContext, demoPage } from "@/demo/pages";
import { DEMO_PAGES } from "@/demo/urls";
import { SNAPSHOT } from "@/market";
import type { DemoKin } from "@/server/kin";
import { RATES } from "@/market/cbu";
import { pageOf, SHOPS } from "@/collect/shops";
import { SOURCES } from "@/sources/registry";
import { statistics } from "@/server/stats";

const { shop, overview } = demoPage("uz");
const real = [...Object.values(prices.goods).flat(), ...more.flatMap((m) => m.offers)];

describe("namuna do'kon", () => {
  it("raqobatchi narxi o'ylab topilmaydi: har biri havolasi va o'qilgan vaqti bilan yozib olingan", () => {
    expect(shop.rivals.length).toBeGreaterThan(40);
    for (const r of shop.rivals) {
      expect(real.find((o) => o.url === r.url), r.title).toMatchObject({ price: r.price, seen_at: r.seen_at, title: r.title });
      // Bitta o'qishdan tarix chiqmaydi: o'zgarish ham, eski narx ham yozilmaydi.
      expect([r.prev, r.changed_at, shop.rivalDays(r.id).length]).toEqual([null, null, 1]);
    }
    expect(overview.moves).toEqual([]);
  });
  it("o'xshash tovarlar ham haqiqiy: sahifasi va rasmi do'konning o'ziniki, ko'p tovarda solishtirishga yetadi", () => {
    const pages = Object.values(alike as Record<string, { list: { url: string; image: string | null; price: number; orders: number | null }[] }>);
    for (const o of pages.flatMap((x) => x.list)) {
      expect(SHOPS.some((x) => x.goods.test(pageOf(x, o.url)))).toBe(true);
      if (o.url.includes("uzum.uz")) expect(o.image ?? "https://images.uzum.uz/").toMatch(/^https:\/\/images\.uzum\.uz\//);
      expect(o.price).toBeGreaterThan(0);
    }
    expect(shop.products.filter((p) => (shop.kin(p)?.list.length ?? 0) >= 3).length).toBeGreaterThanOrEqual(20);
    // Modeli aniq tovar faqat shu modeli bilan solishtiriladi, boshqa do'konlardagisi bilan ham.
    const blender = shop.kin(shop.products.find((p) => p.title.startsWith("Braun MQ7075X"))!)!;
    expect(blender.list.every((o) => /MQ7075X/i.test(o.title))).toBe(true);
    expect(new Set(blender.list.map((o) => o.source)).size).toBeGreaterThanOrEqual(3);
  });
  it("bazadagi yarim yig'ilgan ro'yxat dastur bilan kelgan to'lasini bosib ketmaydi", () => {
    const at = 16, id = DEMO_PAGES[shop.products.find((p) => p.id === at)!.title]!;
    const full = (alike as unknown as DemoKin)[id]!;
    const size = (n: number) => demoShop().kin(demoShop().products.find((p) => p.id === n)!)!.list.length;
    const before = size(at);
    try {
      setLive({}, { [id]: { ...full, list: full.list.slice(0, 1) } } as unknown as DemoKin);
      expect(size(at)).toBe(before);
      setLive({}, { [id]: { ...full, list: full.list.map((o) => ({ ...o, orders: 777 })) } } as unknown as DemoKin);
      expect(demoShop().kin(demoShop().products.find((p) => p.id === at)!)!.list[0]!.orders).toBe(777);
    } finally { setLive({}); }
  });
  it("har havola ruxsat berilgan do'konning tovar sahifasiga olib boradi va namuna vaqtidan keyin emas", () => {
    for (const o of [...real, ...prices.near]) {
      const s = SOURCES.find((x) => x.id === o.source)!;
      expect(s.light === "green" || s.approved, o.source).toBe(true);
      expect(SHOPS.find((s) => s.id === o.source)!.goods.test(o.url), o.url).toBe(true);
      expect(Date.parse(o.seen_at)).toBeLessThanOrEqual(DEMO_AT.getTime());
      expect(DEMO_AT.getTime() - Date.parse(o.seen_at)).toBeLessThan(86_400_000);
    }
  });
  it("solishtirilgan tovar aynan shu tovar", () => {
    const own = new Map(shop.products.map((p) => [p.id, p.title]));
    for (const r of shop.rivals) expect(likeness(own.get(r.product_id)!, r.title), `${own.get(r.product_id)} | ${r.title}`).toBeGreaterThanOrEqual(SAME);
  });
  it("kirill yozuvida brend va model buzilmaydi, qolgan so'z o'giriladi", () => {
    const names = demoShop("uzc").products.map((p) => p.title);
    expect(names).toContain("Xiaomi Electric Kettle 2 чойнак");
    expect(names.join(" ")).not.toMatch(/Хиаоми|Сонй|ЖБЛ/);
  });
  it("har holat bor: zarar, ergashmaslik, aksiya, chizilgan narx", () => {
    expect([overview.loss > 0, overview.dear > 0, overview.raise > 0]).toEqual([true, true, true]);
    expect(new Set([...shop.advices.values()].map((a) => a.advice.kind))).toEqual(new Set(["move", "below_floor", "stay", "far"]));
    expect(new Set(demoAlerts().map((a) => a.kind))).toEqual(new Set(["loss", "attention", "old_price"]));
    const s = statistics(shop, DEMO_AT);
    expect(s.changes.some((c) => c.effect)).toBe(true);
    expect(s.best.length).toBeGreaterThan(0);
  });
  it("sizda bor tovar yangi tovarlar ro'yxatiga tushmaydi, u yerda ham faqat haqiqiy narx", () => {
    const r = run("yangi", demoContext("uz", SNAPSHOT, RATES));
    expect(r.rows.length).toBeGreaterThan(5);
    for (const row of r.rows) {
      expect(shop.products.some((p) => likeness(p.title, row.title) >= SAME), row.title).toBe(false);
      expect(prices.near.find((o) => o.url === row.url)?.price).toBe(row.cells.low);
    }
  });
  it("bazada yangi narx bo'lsa, namuna shuni va uning tarixini ko'rsatadi, qolganiga tegmaydi", () => {
    const [url, old] = [shop.rivals[0]!.url!, shop.rivals[1]!];
    const seen_at = new Date(DEMO_AT.getTime() + 86_400_000).toISOString();
    const days = [{ day: "2026-12-19", low: 500, high: 500, last: 500 }, { day: "2026-12-20", low: 450, high: 450, last: 450 }];
    try {
      setLive({ [url]: { price: 450, prev: 500, changed_at: seen_at, in_stock: true, seen_at, days } });
      const live = demoShop();
      const r = live.rivals.find((x) => x.url === url)!;
      expect([r.price, r.prev, live.rivalDays(r.id)]).toEqual([450, 500, days]);
      expect(live.rivals.find((x) => x.url === old.url)).toMatchObject({ price: old.price, seen_at: old.seen_at });
      expect(demoAt().toISOString()).toBe(seen_at);
    } finally { setLive({}); }
    expect(demoAt()).toEqual(DEMO_AT);
  });
  it("30 kunlik son kunlik sotuvdan sanaladi, uchta joyda bitta raqam", () => {
    for (const p of shop.products.filter((x) => x.marketplace === "uzum")) {
      const last = demoPage("uz").series.slice(-30).map((d) => d.day);
      expect(p.sold30, p.title).toBe(shop.sales.filter((s) => s.product_id === p.id && last.includes(s.day)).reduce((n, s) => n + s.sold, 0));
    }
  });
  it("rus tilida ham to'liq", () => expect(demoShop("ru").products.every((p) => !/[a-z]['\u02BB]/.test(p.title))).toBe(true));
});
