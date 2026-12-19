import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { testShop } from "../fixtures/shop";
import { board } from "@/server/board";
import { exportCsv, parseCsv, readCosts, sheet } from "@/server/csv";

const demo = testShop(new Date("2026-12-19T10:00:00Z"));
const items = board(demo.user, demo.products, demo.history).items;

describe("tannarx jadvali", () => {
  it.each(["uz", "uzc", "ru"] as const)("yuklab olingan jadval o'zgarmay qaytib o'qiladi: %s", (lang) => {
    const back = readCosts(exportCsv(lang, items, demo.products))!;
    expect(back.skipped).toEqual([]);
    expect(back.costs.map((c) => c.id).sort()).toEqual(demo.products.filter((p) => p.cost !== null).map((p) => p.id).sort());
    for (const c of back.costs) expect(c.cost).toBe(demo.products.find((p) => p.id === c.id)!.cost);
  });
  it("tovar nomi Excel formulasiga aylanmaydi", () => {
    for (const title of ["=1+1", "+A1", "-2", "@SUM(A1)", "\t=1"]) {
      const row = parseCsv(exportCsv("uz", [{ ...items[0]!, title }], demo.products))[1]!;
      expect(row[2]).toBe(`'${title}`);
    }
  });
  it("Excel vergul yoki bo'sh joy qo'shsa ham son o'qiladi, tushunarsiz qator aytiladi", () => {
    const csv = "Narxla raqami,Tannarx\r\n1,\"50 000,00\"\r\n2,ellik ming\r\n3,\r\n4,-5\r\n5,0\r\n6,12500\r\n";
    expect(readCosts(csv)).toEqual({ costs: [{ id: 1, cost: 50_000 }, { id: 6, cost: 12_500 }], skipped: [3, 5, 6] });
  });
  it("katta fayl serverni to'xtatib qo'ymaydi", () => {
    const started = performance.now();
    readCosts(";".repeat(900_000));
    readCosts(`Narxla raqami;Tannarx\n${"1;5\n".repeat(19_000)}`);
    expect(performance.now() - started).toBeLessThan(1_500);
  });
  it("matn doim qo'shtirnoqda: vergulda bo'linadigan Excel'da ham formula chiqmaydi", () => {
    expect(exportCsv("uz", [{ ...items[0]!, title: "Termos,=HYPERLINK(1)" }], demo.products)).toContain(`"Termos,'=HYPERLINK(1)"`);
    expect(exportCsv("uz", [{ ...items[0]!, title: 'Nice,"=HYPERLINK(1)"' }], demo.products)).toContain(`Nice,""'=HYPERLINK(1)`);
    expect(sheet([["Nice\n=HYPERLINK(1)"]])).toContain('"Nice =HYPERLINK(1)"');
    expect(sheet([["https://x.uz/a,-b"]])).toContain('"https://x.uz/a%2C-b"');
  });
  it("begona fayl qabul qilinmaydi va hech qaysi matn yiqitmaydi", () => {
    expect(readCosts("a;b\n1;2")).toBeNull();
    fc.assert(fc.property(fc.string(), (s) => void readCosts(s)));
    fc.assert(fc.property(fc.array(fc.string({ minLength: 1 }).filter((s) => s.trim() !== "" && !/^[=+\-@\t\r\uFEFF]/.test(s)), { minLength: 2, maxLength: 4 }), (cells) => {
      const line = cells.map((c) => `"${c.replace(/"/g, '""')}"`).join(";");
      expect(parseCsv(`"a";"b"\n${line}`)[1]).toEqual(cells);
    }));
  });
});
