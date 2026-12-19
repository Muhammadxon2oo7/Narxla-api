import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { onButton, onText, start, START, type State, type Turn } from "@/bot/flow";
import { DEMO_USER } from "@/demo/build";
import { uz } from "@/i18n/uz";

const u = { ...DEMO_USER };
const plain = (t: Turn) => (t.reply?.text ?? "").replace(/<[^>]+>/g, "").replace(/\u00A0/g, " ");
const datas = (t: Turn) => (t.reply?.buttons ?? []).flat().flatMap((x) => ("data" in x ? [x.data] : []));

describe("suhbat", () => {
  it("ikki qadamda natija: tugma, keyin summa", () => {
    const a = start(u);
    expect(datas(a)).toContain("c:14546");
    const b = onButton(a.state, "c:14546", u);
    expect(b.state).toEqual({ ask: "cost", cat: 14546 });
    const c = onText(b.state, "50 000", u);
    expect(plain(c)).toContain("Kamida 82 300 so\u02BBmga soting");
    expect(plain(c)).toContain("116 200");
    expect(plain(c)).toContain("75 200 so\u02BBmdan 98 300 so\u02BBmgacha");
  });
  it("bitta xabarda: tovar va summa, keyin bitta tugma", () => {
    const a = onText(START, "termos 58 000", u);
    const pick = datas(a)[0]!;
    expect(pick).toMatch(/^r:\d+:58000$/);
    expect(plain(onButton(a.state, pick, u))).toContain("Kamida 93 300");
  });
  it("natijadan keyin boshqa narx yozilsa, shu narx tekshiriladi", () => {
    const s: State = { ask: "price", cat: 14546, cost: 50_000 };
    expect(plain(onText(s, "79 000", u))).toMatch(/zarar[\s\S]*82 300/);
    expect(plain(onText(s, "116 200", u))).toContain("23 281");
  });
  it("batafsil ro'yxat yig'indisi narxga teng", () => {
    const lines = plain(onButton(START, "m:14546:50000", u)).split("\n");
    const price = Number(lines[0]!.match(/^[\d ]+/)![0].replace(/ /g, ""));
    expect(lines.slice(1).map((l) => Number(l.split(": ")[1]!.replace(/[^\d]/g, ""))).reduce((x, y) => x + y, 0)).toBe(price);
  });
  it("chegirma: foiz tanlanadi, zarar aniq aytiladi", () => {
    expect(datas(onButton(START, "d:14546:50000", u))).toContain("d:14546:50000:1000");
    expect(plain(onButton(START, "d:14546:50000:3000", u))).toContain("zarar");
    expect(plain(onButton(START, "d:14546:50000:1000", u))).toContain("1,6 barobar");
  });
  it("\"50\" yozilsa taxmin qilmay so'raydi", () => {
    expect(datas(onText({ ask: "cost", cat: 14546 }, "50", u))).toEqual(["r:14546:50000", "r:14546:50"]);
  });
  it("topilmagan tovar va tushunarsiz summa yo'lni yopib qo'ymaydi", () => {
    expect(plain(onText(START, "zzqqxx", u))).toContain(uz["bot.none"].split(".")[0]!.replace(/'/g, "\u02BB"));
    expect(onText({ ask: "cost", cat: 14546 }, "12.3", u).state).toEqual({ ask: "cost", cat: 14546 });
  });
  it("buzilgan yoki eski tugma yiqitmaydi", () => {
    for (const d of ["", "c:abc", "r:1:1", "m:99999999:5", "d:14546:50000:99999", "s:14546:50000", "x:1", "r:14546:-5", "r:14546:1e99"]) expect(() => onButton(START, d, u)).not.toThrow();
    fc.assert(fc.property(fc.string(), (s) => void onButton(START, s, u)));
    fc.assert(fc.property(fc.string(), fc.constantFrom<State>(START, { ask: "cost", cat: 14546 }, { ask: "price", cat: 14546, cost: 50_000 }), (s, st) => void onText(st, s, u)), { numRuns: 60 });
  });
  it.each(["uz", "uzc", "ru"] as const)("Telegram chegaralari: tugma 64 baytdan, matn 4096 belgidan oshmaydi: %s", (lang) => {
    const me = { ...u, lang };
    for (const t of [start(me), onText(START, "termos 999999000", me), onButton(START, "r:14546:50000", me), onButton(START, "m:14546:500000000", me), onButton(START, "e", me), onButton(START, "d:14546:500000000:1000", me)]) {
      for (const d of datas(t)) expect(Buffer.byteLength(d)).toBeLessThanOrEqual(64);
      expect(t.reply!.text.length).toBeLessThan(4_096);
    }
  });
});
