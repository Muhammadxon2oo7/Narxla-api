import * as fc from "fast-check";
import { expect, it } from "vitest";
import { decodeShare, encodeShare, type Shared } from "@/core/share";
import { MAX_SOM } from "@/core/money";

const som = fc.integer({ min: 1, max: MAX_SOM });
const shared: fc.Arbitrary<Shared> = fc.record({
  cat: fc.integer({ min: 1, max: 999_999 }), price: som, margin: fc.integer({ min: 100, max: 6_000 }),
  form: fc.record({
    cost: som, litres: fc.option(fc.integer({ min: 1, max: 10_000 })), tax: fc.constantFrom("yatt", "self", "company", "unknown"),
    ads: fc.integer({ min: 0, max: 5_000 }), returns: fc.integer({ min: 0, max: 5_000 }), payout: fc.constantFrom("biweekly", "weekly", "daily", "urgent"),
    other: fc.integer({ min: 0, max: 99_000 }), delivery: fc.option(fc.integer({ min: 1, max: 99_000 })),
  }),
});
it("havoladan aynan o'sha hisob chiqadi va Telegram chegarasiga sig'adi", () => {
  fc.assert(fc.property(shared, (s) => {
    const code = encodeShare(s)!;
    expect(code).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(decodeShare(code)).toEqual(s);
  }));
});
it("buzilgan havola yiqitmaydi va chegaradan katta son qabul qilinmaydi", () => {
  fc.assert(fc.property(fc.string(), (s) => { decodeShare(s); decodeShare(`h-${s}`); }));
  for (const bad of [undefined, ["h"], "h-1-1", `h-${Array(11).fill("zzzzzzzz").join("-")}`, "h-0-1-1-0-0-0-0-0-0-0-2s", "h-1-1-1-0-0-0-0-0-0-0-0"]) expect(decodeShare(bad)).toBeNull();
});
