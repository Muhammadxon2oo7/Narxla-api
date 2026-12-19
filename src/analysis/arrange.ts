import { atLeast, momentName, num, pct, signed, times10, type Translator } from "@/i18n/format";
import { METRICS, type MetricId } from "./metrics";
import type { Cell, Impact, ModuleId, Row, Tone } from "./types";

/** Jadval ko'rinishi manzilda turadi: havola, saqlangan ko'rinish va yuklab olingan fayl bir xil qatorlarni beradi. */
export interface Look { q: string; sort: { key: MetricId | "title"; up: boolean } | null; tone: Tone | null; pick: string[] }
export const LOOK_KEYS = ["q", "s", "h", "t"] as const;
export const VIEW_PATH = /^\/tahlil\/[a-z-]{2,20}(\?[\w=&%.,+-]*)?$/;
const TONES: readonly Tone[] = ["loss", "attention", "ok"];

export function lookFrom(v: Record<string, string | undefined>): Look {
  const [key, way] = (v.s ?? "").split(".");
  const known = key === "title" || (key !== undefined && Object.hasOwn(METRICS, key));
  return {
    q: (v.q ?? "").slice(0, 60),
    sort: known && (way === "up" || way === "down") ? { key: key as MetricId | "title", up: way === "up" } : null,
    tone: TONES.find((x) => x === v.h) ?? null,
    pick: (v.t ?? "").split(",").filter((x) => /^\w{1,12}$/.test(x)).slice(0, 20),
  };
}
export function lookTo(l: Look): [string, string][] {
  return [["q", l.q.trim()], ["s", l.sort ? `${l.sort.key}.${l.sort.up ? "up" : "down"}` : ""], ["h", l.tone ?? ""], ["t", l.pick.join(",")]].filter((x): x is [string, string] => x[1] !== "");
}

const plain = (s: string) => s.toLowerCase();
export function arrange(rows: Row[], l: Look): Row[] {
  const needle = plain(l.q.trim());
  const list = rows.filter((r) => (l.pick.length === 0 || l.pick.includes(r.id)) && (!l.tone || r.tone === l.tone) && (!needle || plain(`${r.title} ${r.note ?? ""}`).includes(needle)));
  if (!l.sort) return list;
  const { key, up } = l.sort;
  const of = (r: Row): Cell => (key === "title" ? r.title : (r.cells[key] ?? null));
  // Noma'lum qiymat doim oxirida: u eng katta ham, eng kichik ham emas.
  return list.map((r) => ({ r, v: of(r) })).sort((a, b) => (a.v === null || b.v === null ? Number(a.v === null) - Number(b.v === null) : (up ? 1 : -1) * (typeof a.v === "string" ? a.v.localeCompare(String(b.v)) : a.v - Number(b.v)))).map((x) => x.r);
}

/** Ishorasi muhim bo'lgan foizlar: plyus yoki minus bilan yoziladi. */
const SIGNED: ReadonlySet<MetricId> = new Set<MetricId>(["gap", "change", "versus", "m1", "m3", "y1"]);
export function show(t: Translator, id: MetricId, v: Cell | undefined): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return METRICS[id] === "moment" ? momentName(t.lang, v) : v;
  switch (METRICS[id]) {
    case "bp": return SIGNED.has(id) || v < 0 ? signed(v) : pct(v);
    case "n10": case "times10": return times10(v);
    case "least": return atLeast(v);
    default: return num(v);
  }
}
/** Faylga: son son bo'lib tushadi, foiz foizda, o'ndan birlar o'z o'rnida. */
export const raw = (t: Translator, id: MetricId, v: Cell | undefined): Cell =>
  v === null || v === undefined ? null : typeof v === "string" ? show(t, id, v) : METRICS[id] === "bp" ? v / 100 : METRICS[id] === "n10" || METRICS[id] === "times10" ? v / 10 : v;

/** Belgining ma'nosi savolga qarab boshqacha aytiladi. */
export function toneText(t: Translator, id: ModuleId, tone: Tone): string {
  const own = `${id}.${tone}`;
  return t(OWN_TONES.has(own) ? (`an.tone.${own}` as "an.tone.orin.ok") : `an.tone.${tone}`);
}
const OWN_TONES: ReadonlySet<string> = new Set(["omil.attention", "omil.ok", "orin.attention", "orin.ok", "talab.attention", "talab.ok", "ozgarish.attention", "aksiya.loss", "aksiya.attention", "aksiya.ok", "eski-narx.loss", "eski-narx.attention", "eski-narx.ok", "xarid.attention", "qoldiq.loss", "qoldiq.attention"]);
export const impactText = (t: Translator, i: Impact): string => (i.low >= i.high * 0.95 ? t.som(i.high) : i.low === 0 ? t("an.upto", { high: t.som(i.high) }) : t("an.range", { low: num(i.low), high: t.som(i.high) }));
