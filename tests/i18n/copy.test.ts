import { describe, expect, it } from "vitest";
import { dayName, fill, LANGS, messages, momentName, num, pct, times10, translator } from "@/i18n";
import { uz, type MessageKey } from "@/i18n/uz";

const keys = Object.keys(uz) as MessageKey[];
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe.each(LANGS.map((l) => l.code))("matn qoidalari: %s", (lang) => {
  const m = messages(lang);
  it("hamma kalit bor, bo'sh matn yo'q", () => {
    expect(Object.keys(m).sort()).toEqual([...keys].sort());
    expect(keys.filter((k) => !m[k].trim())).toEqual([]);
  });
  it("o'zgaruvchilar asosiy matndagi bilan bir xil", () => {
    for (const k of keys) expect(vars(m[k]), k).toEqual(vars(uz[k]));
  });
  it("uzun tire, undov, bezak belgisi va emoji yo'q", () => {
    const banned = /[\u2014\u2013!\u2713\u2714\u2605\u2606\u2728\u{1F300}-\u{1FAFF}]|\.\.\.|…/u;
    expect(keys.filter((k) => banned.test(m[k])).map((k) => `${k}: ${m[k]}`)).toEqual([]);
  });
  it("shior so'zlar yo'q", () => {
    const hype = /ajoyib|sehrli|inqilob|mukammal|noyob|zamonaviy|innovatsion|уникальн|идеальн|революц|волшебн|лучш(ий|ая|ее) в/i;
    expect(keys.filter((k) => hype.test(m[k]))).toEqual([]);
  });
  it("kasbiy atamalar yo'q", () => {
    const jargon = /\b(marja|SKU|unit|ROI|repricer|logistika|elastiklik|floor|margin)\b|марж|репрайс|юнит-экономик|эластичн/i;
    expect(keys.filter((k) => jargon.test(m[k].replace(/\{\w+\}/g, ""))).map((k) => `${k}: ${m[k]}`)).toEqual([]);
  });
  it("gap 28 so'zdan uzun emas", () => {
    const long = keys.flatMap((k) => m[k].split(/(?<=[.?])\s/).filter((s) => s.split(/\s+/).length > 28).map(() => k));
    expect(long).toEqual([]);
  });
});

it("o'zbek lotinida oddiy tutuq qolmagan, kirillda lotin harfi faqat nomlarda", () => {
  for (const k of keys) {
    expect(messages("uz")[k], k).not.toMatch(/['"`]/);
    const left = messages("uzc")[k].replace(/\{\w+\}|\/[a-z]+/g, "").match(/[A-Za-z]+/g) ?? [];
    expect(left.filter((w) => !["Uzum", "Market", "Telegram", "Narxla", "API", "CSV", "Excel", "PDF", "Yandex", "Wildberries", "Ozon", "OLX", "Birbir", "Chrome", "chrome", "extensions", "narxla", "kengaytma", "CC", "BY", "lex", "uz"].includes(w)), k).toEqual([]);
  }
});

describe("raqam va sana", () => {
  it("yozilishi", () => {
    expect(num(1234567)).toBe("1\u00A0234\u00A0567");
    expect(num(-5500)).toBe("\u22125\u00A0500");
    expect([pct(2550), pct(700), pct(1025), pct(0)]).toEqual(["25,5%", "7%", "10,25%", "0%"]);
    expect([times10(15), times10(20)]).toEqual(["1,5", "2"]);
    expect(translator("ru").som(82200)).toBe("82\u00A0200\u00A0сум");
    expect(translator("uzc").som(82200)).toBe("82\u00A0200\u00A0сўм");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
  it("sana Toshkent vaqtida", () => {
    expect(dayName("uz", "2026-12-19")).toBe("19-dekabr");
    expect(dayName("uzc", "2026-12-19", true)).toBe("2026-йил 19-декабрь");
    expect(dayName("ru", "2026-12-19")).toBe("19 декабря");
    expect(momentName("uz", "2026-12-19T20:30:00Z")).toBe("20-dekabr, 01:30");
  });
});
