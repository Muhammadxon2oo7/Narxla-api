import type { Advice } from "@/core/advice";
import type { Translator } from "./format";

/** Tavsiya matni sayt va botda bir joydan chiqadi. Aytadigan gap bo'lmasa null. */
export function adviceText(t: Translator, a: Advice): { head: string; text: string } | null {
  switch (a.kind) {
    case "move": {
      if (a.doubt) return { head: t("advice.move", { price: t.som(a.price) }), text: t("advice.move.doubt", { rival: t.som(a.rival!) }) };
      const why = a.rival === null ? t("item.suggest.text", { profit: t.som(a.profit) }) : t("advice.move.text", { rival: t.som(a.rival), profit: t.som(a.profit) });
      return { head: t("advice.move", { price: t.som(a.price) }), text: a.limited ? `${why} ${t("advice.limited")}` : why };
    }
    case "stay": return a.rival === null ? null : { head: t("advice.stay"), text: t("advice.stay.text", { rival: t.som(a.rival) }) };
    case "below_floor": return { head: t("advice.below_floor"), text: t("advice.below_floor.text", { rival: t.som(a.rival), price: t.som(a.price) }) };
    case "wait": return { head: t("advice.wait"), text: t("advice.wait.text", { price: t.som(a.price) }) };
    case "ask": return { head: t("advice.ask"), text: a.prev === null ? t("advice.ask.far", { rival: t.som(a.rival) }) : t(a.rival > a.prev ? "advice.ask.up" : "advice.ask.text", { prev: t.som(a.prev), rival: t.som(a.rival) }) };
    case "far": return { head: t("advice.far"), text: t("advice.far.text", { rival: t.som(a.rival), price: t.som(a.price), profit: t.som(a.profit), now: t.som(a.now), k: String(a.times10 / 10).replace(".", ",") }) };
    case "no_rival": return a.stale ? { head: t("advice.stale"), text: t("advice.stale.text") } : null;
    default: return null;
  }
}
