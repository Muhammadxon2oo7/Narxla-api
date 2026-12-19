import { deflateRawSync } from "node:zlib";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/db";
import { createLocalUser, ownerRepo } from "@/db/repo";
import { board } from "@/server/board";
import { missingCosts } from "@/server/costs";
import { resolveInputs } from "@/server/inputs";
import { month } from "@/server/stats";
import { openTable, readNumber, tableItems } from "@/server/table";
import { todo } from "@/server/todo";
import { readXlsx } from "@/server/xlsx";
import { zip } from "@/server/zip";
import { dueShops } from "@/sync/shop";
import { importTable } from "@/sync/table";

const text = (s: string) => openTable({ text: s })!;
const items = (s: string) => { const t = text(s); return tableItems(t, t.map); };

describe("jadval o'qish", () => {
  it("sonlar: minglik va kasr belgisi adashtirmaydi", () => {
    const pairs: [string, number | null][] = [["58 000", 58_000], ["58\u00A0000 so'm", 58_000], ["58.000", 58_000], ["58,000", 58_000], ["58,000.50", 58_000.5], ["1.234.567,5", 1_234_567.5], ["25,5%", 25.5], ["12.5", 12.5], ["0.15", 0.15], ["so'm", null], ["", null], ["-5", -5]];
    for (const [s, n] of pairs) expect(readNumber(s), s).toBe(n);
  });
  it.each([
    ["o'zbekcha", "Tovar nomi;Sotuv narxi;Tannarxi;Qoldiq;Sotildi\nTermos;109 000;58 000;18;22"],
    ["ruscha", "Артикул;Наименование товара;Себестоимость;Цена;Остаток;Продано, шт\nA1;Termos;58000;109000;18;22"],
    ["kirillcha", "Товар номи;Тури;Нархи;Таннархи;Қолдиқ;Сотилди\nTermos;;109000;58000;18;22"],
    ["inglizcha, izohli", "Report;;;;\nName,x;;;;\nName;Price;Cost;Stock;Sold\nTermos;109000;58000;18;22"],
  ])("ustunlar nomidan topiladi: %s", (_, s) => expect(items(s)).toMatchObject({ items: [{ title: "Termos", price: 109_000, cost: 58_000, stock: 18, sold: 22 }], skipped: [] }));
  it("eski, chizilgan va eng past narx ustuni sotuv narxi deb olinmaydi", () => {
    expect(items("Nomi;Eski narx;Tannarx;Eng past narx;Hozirgi narx\nTermos;159000;58000;92900;109000").items[0]).toMatchObject({ price: 109_000, cost: 58_000 });
    expect(items("Название;Цена до скидки;Цена\nТермос;159000;109000").items[0]).toMatchObject({ price: 109_000 });
  });
  it.each([
    ["yetkazish muddati pul emas, sotuv summasi dona emas", "Название;Цена;Срок доставки;Количество продаж;Сумма продаж;Остаток\nTermos;109000;3;20;2180000;7", { price: 109_000, delivery: null, sold: 20, stock: 7 }],
    ["bo'sh yangi narx o'rniga hozirgisi", "Название;Новая цена;Текущая цена\nTermos;;109000", { price: 109_000 }],
    ["chegirmadan keyingi narx ustun", "Название;Цена;Цена со скидкой\nTermos;200000;100000", { price: 100_000 }],
    ["shartli narx va QQS olinmaydi", "Название;Цена Premium;Цена;Размер НДС, %\nTermos;95000;109000;12", { price: 109_000, variant: null }],
    ["yetkazish narxi sotuv narxi emas", "Nomi;Hozirgi sotuv narxi;Yetkazish narxi\nTermos;109000;9000", { price: 109_000, delivery: 9_000 }],
    ["kod nom emas", "Tovar kodi;Tovar nomi;Narxi\n778;Termos;109000", { title: "Termos", code: "778" }],
    ["ID nom emas", "Product ID;Product name;Price\n778;Termos;109000", { title: "Termos" }],
    ["komissiya summasi foiz emas", "Nomi;Narx;Komissiya, so'm;Komissiya, %\nTermos;109000;20;15", { commission: 1_500 }],
  ])("o'xshash ustunlar: %s", (_, s, want) => expect(items(s).items[0]).toMatchObject(want));
  it("bir artikulning o'lchamlari alohida tovar", () => expect(items("Артикул;Название;Размер;Цена\nF-1;Futbolka;S;50000\nF-1;Futbolka;M;50000\nF-1;Futbolka;L;60000")).toMatchObject({ skipped: [], items: [{ variant: "S" }, { variant: "M" }, { variant: "L", price: 60_000 }] }));
  it("ataylab uzun yozilgan son serverni band qilmaydi", () => {
    const from = performance.now();
    expect(readNumber(`1${".".repeat(1_000_000)}1`)).toBeNull();
    expect(items(`Nomi;Narx\nTermos;1${".".repeat(1_000_000)}1\nShapka;39000`).items).toHaveLength(1);
    expect(performance.now() - from).toBeLessThan(1_000);
  });
  it("sarlavhasiz ko'chirma: nom va narx o'rnidan topiladi", () => expect(items("Termos\t109 000\nShapka\t39 000").items.map((i) => i.price)).toEqual([109_000, 39_000]));
  it("tushunarsiz va takror qator aytiladi, bo'shi jim o'tadi", () => {
    const out = items("Nomi;Narx\nTermos;109000\n;\nShapka;yo'q\nTermos;99000\n;5000");
    expect(out.items).toHaveLength(1);
    expect(out.skipped).toEqual(["Shapka, yo'q", "Termos, 99000", "5000"]);
  });
  it("foiz: 15, 15% va Excel'dagi 0.15 bir xil", () => expect(items("Nomi;Narx;Komissiya\na1;100;15\nb1;100;15%\nc1;100;0.15").items.map((i) => i.commission)).toEqual([1_500, 1_500, 1_500]));
  it("bo'sh, rasm va ikkilik fayl rad etiladi", () => {
    for (const f of [Buffer.alloc(0), Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0]), Buffer.from("PK\x03\x04buzilgan", "latin1"), Buffer.from("bitta")]) expect(openTable({ file: f })).toBeNull();
  });
  it("Windows-1251 CSV ham ochiladi", () => {
    const cp = (s: string) => Buffer.from([...s].map((c) => { const n = c.charCodeAt(0); return n >= 0x410 && n <= 0x44f ? n - 0x350 : n; }));
    expect(openTable({ file: cp("Название;Цена\nТермос;109000") })!.head).toEqual(["Название", "Цена"]);
  });
});

const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"/><row r="3"><c r="A3" t="inlineStr"><is><t>Termos &amp; qopqoq</t></is></c><c r="B3"/><c r="C3"><v>109000.00000000001</v></c></row></sheetData></worksheet>';
const strings = '<sst><si><t>Nomi</t></si><si><r><t xml:space="preserve">Sotuv </t></r><r><t>narxi</t></r></si></sst>';
describe("Excel fayli", () => {
  it("umumiy va ichki matn, bo'sh katak, yaxlitlanmagan son", () => {
    const file = zip([{ name: "xl/worksheets/sheet1.xml", data: Buffer.from(sheet) }, { name: "xl/sharedStrings.xml", data: Buffer.from(strings) }]);
    expect(readXlsx(file)).toEqual([["Nomi", "", "Sotuv narxi"], ["Termos & qopqoq", "", "109000"]]);
    expect(tableItems(openTable({ file })!, openTable({ file })!.map).items[0]).toMatchObject({ title: "Termos & qopqoq", price: 109_000 });
  });
  it("siqilgan qism ochiladi, haddan kattasi ochilmaydi", () => {
    const packed = (xml: string) => {
      const raw = Buffer.from(xml);
      const data = deflateRawSync(raw);
      const file = zip([{ name: "xl/worksheets/sheet1.xml", data }]);
      // Yozuvchimiz siqmaydi: usul belgisini qo'lda "deflate" qilamiz.
      const index = file.lastIndexOf(Buffer.from("PK\x01\x02", "latin1"));
      file.writeUInt16LE(8, index + 10);
      return file;
    };
    expect(readXlsx(packed(sheet))).toEqual([["Termos & qopqoq", "", "109000"]]);
    expect(readXlsx(packed(" ".repeat(31_000_000)))).toBeNull();
  });
  const book = (sheets: string[], shared = "") => zip([...sheets.map((data, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: Buffer.from(data) })), { name: "xl/sharedStrings.xml", data: Buffer.from(shared) }]);
  const rowsOf = (...rows: string[][]) => `<worksheet>${rows.map((r) => `<row>${r.map((v) => (/^[\d.]+$/.test(v) ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t>${v}</t></is></c>`)).join("")}</row>`).join("")}</worksheet>`;
  it("kasr son ming barobar oshmaydi, 15,5% foiz bo'lib qoladi", () => {
    const t = openTable({ file: book([rowsOf(["Nomi", "Narx", "Tannarx", "Komissiya"], ["Termos", "109000", "58333.333", "0.155"], ["Shapka", "39000", "17000", "12.375"])]) })!;
    expect(tableItems(t, t.map).items).toMatchObject([{ cost: 58_333, commission: 1_550 }, { cost: 17_000, commission: 1_238 }]);
  });
  it("izoh varag'idan keyingi tovarlar varag'i topiladi", () => {
    const t = openTable({ file: book([rowsOf(["Yo'riqnoma"], ["Faylni o'zgartirmang", "diqqat"]), rowsOf(["Nomi", "Narx"], ["Termos", "109000"])]) })!;
    expect(tableItems(t, t.map).items).toMatchObject([{ title: "Termos", price: 109_000 }]);
  });
  it("bo'sh umumiy matn keyingilarini surib yubormaydi", () => {
    const cells = '<worksheet><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row><row><c t="s"><v>3</v></c><c><v>100</v></c></row></worksheet>';
    expect(readXlsx(book([cells], "<sst><si><t>Nomi</t></si><si><t>Narx</t></si><si/><si><t>Termos</t></si></sst>"))).toEqual([["Nomi", "Narx"], ["Termos", "100"]]);
  });
  it.each(["<row>", "<row><c>", "<c ", "<row", "<row><c><v"])("yopilmagan teglar serverni band qilmaydi: %s", (part) => {
    const from = performance.now();
    readXlsx(book([part.repeat(400_000)], "<si><rPh><t".repeat(200_000)));
    expect(performance.now() - from).toBeLessThan(2_000);
  });
});

describe("boshqa marketdagi do'kon", () => {
  let db: Db;
  let me: number;
  beforeEach(() => { db = openDb(":memory:"); me = createLocalUser(db); });
  const open = () => ownerRepo(db, me).addTableShop({ marketplace: "yandex", name: "Do'kon", commission: 1_500, delivery: 9_000 });
  const load = (id: number, s: string, day: string, replace = false) => importTable(db, me, id, items(s).items, { replace, now: new Date(`2026-12-${day}T06:00:00Z`) });

  it("foyda egasi aytgan foiz va yetkazish puli bilan hisoblanadi, jadvaldagisi ustun turadi", () => {
    load(open(), "Nomi;Turi;Narx;Tannarx;Komissiya\nDaftar;5 dona;48000;21000;\nDaftar;10 dona;90000;40000;12", "10");
    const repo = ownerRepo(db, me);
    const [a, b] = repo.products();
    expect(a!.external_product).toBe(b!.external_product);
    expect(resolveInputs(a!, repo.user()!)).toMatchObject({ inputs: { cost: 21_000, commission: 1_500, logistics: 9_000, payoutFee: 0 }, origins: { commission: "you", logistics: "you" }, missing: [] });
    expect(resolveInputs(b!, repo.user()!).inputs!.commission).toBe(1_200);
  });
  it("qayta yuklansa tovar yangilanadi: tarix, tannarx va o'zgarish saqlanadi", () => {
    const id = open();
    load(id, "Artikul;Nomi;Narx;Tannarx\nA1;Daftar;48000;21000\nA2;Qalam;9000;3000", "10");
    load(id, "Artikul;Nomi;Narx\nA1;Daftar yangi;45000", "11");
    const repo = ownerRepo(db, me);
    const p = repo.products().find((x) => x.code === "A1")!;
    expect(p).toMatchObject({ title: "Daftar yangi", price: 45_000, cost: 21_000 });
    expect(repo.products()).toHaveLength(2);
    expect(repo.history(p.id).map((h) => h.last)).toEqual([48_000, 45_000]);
    expect(repo.changes()).toMatchObject([{ was: 48_000, price: 45_000 }]);
    expect(repo.changes(100, undefined, true)).toEqual([]);
    load(id, "Artikul;Nomi;Narx\nA1;Daftar;45000", "12", true);
    expect(repo.products()).toHaveLength(1);
  });
  it.each([
    ["artikul ustuni keyin qo'shilsa", "Nomi;Narx;Tannarx\nTermos;109000;58000\nShapka;39000;17000", "Artikul;Nomi;Narx\nA1;Termos;105000\nA2;Shapka;39000"],
    ["artikul ustuni olib tashlansa", "Artikul;Nomi;Narx;Tannarx\nA1;Termos;109000;58000\nA2;Shapka;39000;17000", "Nomi;Narx\nTermos;105000\nShapka;39000"],
    ["tur ustuni qo'shilsa", "Nomi;Narx;Tannarx\nTermos;109000;58000\nShapka;39000;17000", "Nomi;Turi;Narx\nTermos;kumush;105000\nShapka;qizil;39000"],
    ["nomi o'zgarsa, artikuli bir xil", "Artikul;Nomi;Narx;Tannarx\nA1;Termos;109000;58000\nA2;Shapka;39000;17000", "Artikul;Nomi;Narx\nA1;Termos 1 litr;105000\nA2;Shapka;39000"],
  ])("tannarx yo'qolmaydi: %s", (_, before, after) => {
    const id = open();
    load(id, before, "10");
    const ids = ownerRepo(db, me).products().map((p) => p.id).sort();
    load(id, after, "11", true);
    const now = ownerRepo(db, me).products();
    expect(now.map((p) => p.id).sort()).toEqual(ids);
    expect(now.map((p) => p.cost).sort()).toEqual([17_000, 58_000]);
  });
  it("boshqa o'lcham eskisining tannarxini olmaydi", () => {
    const id = open();
    load(id, "Artikul;Nomi;Turi;Narx;Tannarx\nF1;Futbolka;S;50000;20000", "10");
    load(id, "Artikul;Nomi;Turi;Narx\nF1;Futbolka;M;52000", "11", true);
    expect(ownerRepo(db, me).products()).toMatchObject([{ variant: "M", cost: null }]);
  });
  it("Uzum navbatiga tushmaydi, begona odam yoza olmaydi", () => {
    const id = open();
    expect(dueShops(db)).toEqual([]);
    const other = createLocalUser(db);
    expect(importTable(db, other, id, items("Nomi;Narx\nDaftar;48000").items)).toEqual([]);
    expect(ownerRepo(db, other).setTerms(id, { commission: 1, delivery: 1 })).toBe(false);
    expect(ownerRepo(db, me).products()).toEqual([]);
  });
  it("tannarx so'rovi: ko'p sotilgani tepada, hamma turi bo'sh tovar bir marta so'raladi", () => {
    load(open(), "Nomi;Turi;Narx;Tannarx;Sotildi\nDaftar;5 dona;48000;;3\nDaftar;10 dona;90000;;4\nQalam;;9000;;20\nShapka;qizil;39000;17000;50\nShapka;oq;41000;;1", "10");
    const asks = missingCosts(ownerRepo(db, me).products());
    expect(asks).toMatchObject([
      { title: "Qalam", all: false, variants: 1, sold: 20 },
      { title: "Daftar", all: true, variants: 2, price: 48_000, sold: 7, note: null },
      { title: "Shapka", all: false, variants: 1, note: "oq", sold: 1 },
    ]);
  });
  it("oylik tahlil: bo'laklar va qolgani savdoga teng, tannarxsiz sotuv alohida aytiladi", () => {
    load(open(), "Nomi;Narx;Tannarx;Sotildi\nDaftar;48000;21000;10\nChiroq;60000;58000;2\nQalam;9000;;20", "10");
    const repo = ownerRepo(db, me);
    const m = month(repo.products(), repo.user()!)!;
    expect(m).toMatchObject({ revenue: 600_000, sold: 12, missed: 20, main: 1, mainShare: 100 });
    expect(m.parts.reduce((a, p) => a + p.sum, m.left)).toBe(m.revenue);
    expect(m.items.map((i) => [i.title, i.kept > 0])).toEqual([["Daftar", true], ["Chiroq", false]]);
    expect(m.markets).toEqual([{ market: "yandex", revenue: m.revenue, left: m.left, sold: 12 }]);
    // Savdoning o'zida tannarxsizi ham bor: tushumi kattasi tepada.
    expect(m.all).toMatchObject({ revenue: 780_000, sold: 32 });
    expect(m.all.sellers.map((x) => [x.title, x.revenue, x.soldAll])).toEqual([["Daftar", 480_000, null], ["Qalam", 180_000, null], ["Chiroq", 120_000, null]]);
  });
  it("nima qilish kerak: sotilmagan tovar va tannarxsiz turlar alohida aytiladi", () => {
    load(open(), "Nomi;Turi;Narx;Tannarx;Sotildi\nChiroq;;60000;58000;0\nDaftar;katta;48000;21000;3\nDaftar;kichik;30000;;4\nQalam;;9000;;20", "10");
    const repo = ownerRepo(db, me);
    const tasks = todo(board(repo.user()!, repo.products(), (id) => repo.history(id)), new Map());
    const loss = tasks.find((x) => x.kind === "loss")!;
    expect(loss).toMatchObject({ title: "Chiroq", sold: 0, count: 1 });
    expect(loss.kind === "loss" && loss.floor! > loss.price && loss.to! >= loss.floor!).toBe(true);
    expect(tasks.find((x) => x.kind === "cost")).toEqual({ kind: "cost", count: 1, part: 1 });
  });
});
