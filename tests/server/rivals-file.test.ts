import { beforeEach, describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { openDb, type Db } from "@/db";
import { createLocalUser, ownerRepo, RIVALS_MAX } from "@/db/repo";
import { exportRivals, parseCsv, readRivals } from "@/server/csv";
import { importRivalRows } from "@/server/rival-file";
import { syncShop } from "@/sync/shop";
import type { UzumReader } from "@/uzum/client";

let db: Db, user: number, mine: number;
const repo = () => ownerRepo(db, user);
const load = (text: string) => {
  const read = readRivals(text)!;
  const done = importRivalRows(db, repo().user()!, read.rows);
  return { count: done.count, skipped: [...read.skipped, ...done.skipped] };
};
const HEAD = "Narxla raqami;Raqobatchi raqami;Raqobatchi havolasi;Raqobatchi do'koni;Raqobatchi narxi";
beforeEach(async () => {
  db = openDb(":memory:");
  user = createLocalUser(db);
  const id = repo().saveShop(10, "Do'kon", "shifr");
  const products = [{ productId: 1, title: "Termos", category: null, commission: null, skuList: [{ skuId: 11, skuTitle: null, skuFullTitle: null, characteristics: null, price: 100_000, purchasePrice: 50_000, commission: 15, archived: false, quantityActive: 3, quantityFbs: 0 }] }];
  await syncShop(db, repo().shop(id)!, { reader: { shops: async () => [], products: async () => products, sales: async () => [] } as unknown as UzumReader, now: new Date() });
  mine = repo().products()[0]!.id;
});

describe("raqobatchilar jadvali", () => {
  it("qo'shadi, keyin o'sha faylni tuzatib yuklasa yangilaydi, ikkilanmaydi", () => {
    expect(load([HEAD, `${mine};;https://uzum.uz/uz/product/termos-777?skuId=71;Do'kon B;95 000`, `${mine};;https://dokon.uz/tovar/1;;"90000,00"`, `${mine};;;Chorsu;88000`, `${mine};;;;`].join("\n"))).toEqual({ count: 3, skipped: [] });
    expect(repo().rivals()).toMatchObject([{ title: "Chorsu", url: null, price: 88_000, source: "hand" }, { title: "dokon.uz", price: 90_000 }, { external_product: 777, external_sku: 71, seller: "Do'kon B" }]);
    for (const lang of ["uz", "uzc", "ru"] as const) {
      const file = exportRivals(lang, repo().products(), repo().rivals());
      expect(parseCsv(file)).toHaveLength(5);
      expect(load(file)).toEqual({ count: 0, skipped: [] });
    }
    expect(load(exportRivals("uz", repo().products(), repo().rivals()).replace("88000", "86000"))).toEqual({ count: 1, skipped: [] });
    expect(repo().rivals()).toHaveLength(3);
    expect(repo().rivals()[0]).toMatchObject({ title: "Chorsu", price: 86_000, prev: 88_000 });
  });
  it("narxi o'zgarmagan eskirgan qator yangi bo'lib qolmaydi", () => {
    load([HEAD, `${mine};;;Chorsu;88000`].join("\n"));
    db.prepare("UPDATE rivals SET seen_at = '2026-01-01T00:00:00.000Z'").run();
    load(exportRivals("uz", repo().products(), repo().rivals()));
    expect(repo().rivals()[0]!.seen_at).toBe("2026-01-01T00:00:00.000Z");
  });
  it("o'z tovari, begona tovar, buzuq havola, narxsiz va ortiqcha qator aytiladi", () => {
    const many = Array.from({ length: RIVALS_MAX + 1 }, (_, i) => `${mine};;;Do'kon ${i};${1_000 + i}`);
    expect(load([HEAD, `${mine};;https://uzum.uz/uz/product/x-1;;5000`, "999;;;A;5000", `${mine};;havola emas;A;5000`, `${mine};;;A;arzon`, ...many].join("\n")).skipped.sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6 + RIVALS_MAX]);
    const bob = createLocalUser(db);
    expect(importRivalRows(db, ownerRepo(db, bob).user()!, [{ line: 2, product: mine, rival: null, link: "", name: "A", price: 5_000 }])).toEqual({ count: 0, skipped: [2] });
  });
  it("begona fayl qabul qilinmaydi, hech qaysi matn yiqitmaydi", () => {
    expect(readRivals("a;b\n1;2")).toBeNull();
    expect(readRivals([])).toBeNull();
    fc.assert(fc.property(fc.string(), (s) => void readRivals(`${HEAD}\n${s}`)));
  });
});
