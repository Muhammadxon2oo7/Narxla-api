import type { Advice } from "@/core/advice";
import type { Worth } from "@/core/worth";
import { shopName } from "@/sources/registry";
import type { Translator } from "./format";

/** Narx qaysi do'konlardagi nechta tovardan chiqqani: "Uzum Market 9 ta, Olcha 4 ta". */
export const fromLine = (t: Translator, from: Worth["from"]): string => from.map((f) => t("worth.from.one", { shop: shopName(f.source), n: f.n })).join(", ");
/** Tavsiya matni sayt va botda bir joydan chiqadi. Aytadigan gap bo'lmasa null. */
export function adviceText(t: Translator, a: Advice): { head: string; text: string } | null {
  switch (a.kind) {
    case "move": {
      if (a.by) return { head: t("advice.move", { price: t.som(a.price) }), text: [t("advice.market.text", { mid: t.som(a.mid!), profit: t.som(a.profit) }), a.limited ? t("advice.limited") : a.held && t("advice.market.held")].filter(Boolean).join(" ") };
      if (a.doubt) return { head: t("advice.move", { price: t.som(a.price) }), text: t("advice.move.doubt", { rival: t.som(a.rival!) }) };
      const why = a.rival === null ? t("item.suggest.text", { profit: t.som(a.profit) }) : t("advice.move.text", { rival: t.som(a.rival), profit: t.som(a.profit) });
      return { head: t("advice.move", { price: t.som(a.price) }), text: [why, a.above && t("advice.above"), a.limited && t("advice.limited")].filter(Boolean).join(" ") };
    }
    case "stay": return a.rival === null ? null : { head: t("advice.stay"), text: t(a.by ? "advice.market.stay" : "advice.stay.text", { rival: t.som(a.rival) }) };
    case "fair": return { head: t(a.limited ? "advice.move" : "advice.fair", { price: t.som(a.price) }), text: [a.rival !== null ? t("advice.fair.rival", { rival: t.som(a.rival) }) : !(a.limited && a.fit === a.mid) && t("advice.fair.text", { mid: t.som(a.mid) }), a.limited && t(a.fit > a.price ? "advice.fair.up" : "advice.fair.down", { fit: t.som(a.fit) }), t("advice.fair.cost")].filter(Boolean).join(" ") };
    case "below_floor": if (a.by) return { head: t("advice.market.floor"), text: t("advice.market.floor.text", { mid: t.som(a.rival), price: t.som(a.price) }) }; return { head: t("advice.below_floor"), text: t("advice.below_floor.text", { rival: t.som(a.rival), price: t.som(a.price) }) };
    case "wait": return { head: t("advice.wait"), text: t("advice.wait.text", { price: t.som(a.price) }) };
    case "ask": return { head: t("advice.ask"), text: a.prev === null ? t("advice.ask.far", { rival: t.som(a.rival) }) : t(a.rival > a.prev ? "advice.ask.up" : "advice.ask.text", { prev: t.som(a.prev), rival: t.som(a.rival) }) };
    case "far": return { head: t("advice.far"), text: t(a.by ? "advice.market.far" : "advice.far.text", { rival: t.som(a.rival), price: t.som(a.price), profit: t.som(a.profit), now: t.som(a.now), k: String(a.times10 / 10).replace(".", ",") }) };
    case "no_rival": return a.stale ? { head: t("advice.stale"), text: t("advice.stale.text") } : null;
    default: return null;
  }
}
