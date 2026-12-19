import type { Alert } from "@/db/repo";
import type { Translator } from "./format";

/** Ogohlantirish matni sayt va botda bir joydan chiqadi. */
export function alertText(t: Translator, a: Alert): { head: string; text: string } {
  const sum = (n: number | null) => (n === null ? "" : t.som(Math.abs(n)));
  const vars = { title: a.title ?? "", price: sum(a.price), floor: sum(a.floor), profit: sum(a.profit), lowest: sum(a.lowest), was: sum(a.was), rival: sum(a.rival), advice: sum(a.advice) };
  const text = t(`alerts.${a.kind}.text`, vars);
  return { head: t(`alerts.${a.kind}`, vars), text: a.kind === "rival" && a.advice !== null && a.profit !== null ? `${text} ${t("alerts.rival.advice", vars)}` : text };
}
