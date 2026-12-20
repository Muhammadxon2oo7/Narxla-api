import type { Advice } from "@/core/advice";
import { effort, FAR } from "@/core/effort";
import { ASSUMED_LITRES } from "@/core/form";
import type { Som } from "@/core/money";
import { logisticsFee } from "@/tariffs";
import type { BoardView, ItemView } from "./board";

/**
 * "Nima qilish kerak": do'kondagi hamma tekshiruvdan bitta qisqa ro'yxat.
 * Bitta tovarga bitta ish, turlari birlashtiriladi. Tartib bitta o'lchovda: 30 kunda shu ishga bog'liq pul.
 * Raqobatchisi bor tovarda tavsiya bozordan chiqadi, xohlagan foyda faqat bozor noma'lum bo'lganda asos bo'ladi.
 */
export type Task =
  | { kind: "size" | "loss" | "rival" | "fair" | "far" | "hold" | "check" | "thin"; id: number; title: string; variant: string | null; count: number; sold: number | null; price: Som; profit: Som; floor: Som | null; to: Som | null; gain: Som | null; rival: Som | null; /** O'xshashlarining o'rtacha narxi. */ mid: Som | null; weight: number; /** Xohlagan foydaga bir kunda yetib bo'lmaydi: bu oradagi narx. */ step?: true }
  | { kind: "promo"; good: number; /** Zarar yo'q, lekin avvalgi foyda uchun sotuv uch barobardan ko'p oshishi kerak. */ weak: number; bad: number; unknown: number }
  | { kind: "cost"; /** Birorta ham turi yozilmagan tovarlar. */ count: number; /** Qolgan tovarlardagi yozilmagan turlar. */ part: number };
type ItemTask = Extract<Task, { id: number }>;

/** O'lcham yozilsa, haq qanchaga tushishi: hajmi noma'lum, shuning uchun taxminiy hajm bilan. */
export const sizeFees = () => ({ now: logisticsFee(null), after: logisticsFee(ASSUMED_LITRES) });

function taskOf(i: ItemView, advice: Advice | undefined): ItemTask | null {
  const sold = i.sold30 ?? 0;
  const profit = i.result?.profit ?? 0;
  const base = { id: i.id, title: i.title, variant: i.variant, count: 1, sold: i.sold30, price: i.price, profit, floor: i.floor, to: i.to, gain: i.gain, rival: i.rival, mid: i.mid };
  /** Sotuvi noma'lum yoki nol bo'lsa ham tartib yo'qolmasin. */
  const worth = (perOne: number) => Math.abs(perOne) * (sold || 0.001);
  if (i.noSize) {
    const { now, after } = sizeFees();
    return { ...base, kind: "size", to: null, weight: worth(now - after) };
  }
  // Tannarxi yozilmagan tovarda ham bozorga mos narx aytiladi.
  if (advice?.kind === "fair") return { ...base, kind: "fair", to: advice.price, gain: null, rival: advice.rival, weight: worth(advice.price - i.price) };
  if (!i.result) return null;
  const alike = advice !== undefined && "by" in advice && advice.by === "market";
  if (advice?.kind === "ask") return { ...base, kind: "check", to: null, rival: advice.rival, weight: worth(profit) };
  // O'xshashlarga qarab "tushirmang" deyish ish emas: narx joyida qoladi.
  if (advice?.kind === "far" && !alike) return { ...base, kind: "far", to: advice.price, gain: advice.profit, rival: advice.rival, weight: worth(advice.profit) };
  const market = advice?.kind === "move" && (advice.rival !== null || alike);
  if (i.state === "loss") {
    const own = advice?.kind === "move" ? i.to : i.rival === null ? (i.suggested?.price ?? i.floor) : i.floor;
    return { ...base, kind: "loss", to: market ? i.to : own, gain: market ? i.gain : null, weight: worth(market ? i.gain! - profit : profit) };
  }
  // Ko'tarsa qo'shimcha foyda, tushirsa saqlab qolinadigan foyda turibdi.
  if (market && alike) return { ...base, kind: "fair", weight: worth(i.gain! - profit) };
  if (market) return { ...base, kind: "rival", weight: worth(i.to! > i.price ? i.gain! - profit : i.gain!) };
  if (advice?.kind === "below_floor" && !alike) return { ...base, kind: "hold", to: null, gain: null, weight: worth(profit) };
  if (i.rival === null && i.state === "attention" && i.suggested && i.suggested.price > i.price) return { ...base, kind: "thin", to: i.to ?? i.suggested.price, gain: null, weight: worth(profit), ...(i.to !== null && i.to !== i.suggested.price && { step: true as const }) };
  return null;
}

export function todo(view: BoardView, advices: Map<number, { advice: Advice }>): Task[] {
  const items = view.items.flatMap((i) => taskOf(i, advices.get(i.id)?.advice) ?? []);
  const groupOf = new Map(view.items.map((i) => [i.id, i.group]));
  const tasks = [...Map.groupBy(items, (x) => `${x.kind}:${groupOf.get(x.id)}`).values()]
    .map((same): ItemTask => ({ ...same.reduce((a, b) => (b.weight > a.weight ? b : a)), count: same.length, sold: same.every((x) => x.sold === null) ? null : same.reduce((s, x) => s + (x.sold ?? 0), 0), weight: same.reduce((s, x) => s + x.weight, 0) }))
    .sort((a, b) => b.weight - a.weight || a.id - b.id);

  const groups = Map.groupBy(view.items, (i) => i.group);
  const count = (test: (i: ItemView) => boolean) => [...groups.values()].filter((g) => g.some(test)).length;
  const thin = (i: ItemView) => i.promo!.result !== null && i.result !== null && (effort({ profit: i.result.profit, gain: i.promo!.result.profit }) ?? 0) >= FAR;
  const offered = (i: ItemView) => i.promo !== null && !i.promo.joined;
  // Har tovar bitta guruhga tushadi, turlari har xil bo'lsa eng yomoni olinadi: sonlar yig'indisi taklif soniga teng.
  const worst = [...groups.values()].flatMap((g) => {
    const list = g.filter(offered);
    if (list.length === 0) return [];
    return [list.some((i) => i.promo!.state === "loss") ? "bad" : list.some(thin) ? "weak" : list.some((i) => i.promo!.state === null) ? "unknown" : "good"] as const;
  });
  const deals = (k: (typeof worst)[number]) => worst.filter((x) => x === k).length;
  const bare = (i: ItemView) => i.missing.includes("cost");
  const cost = count(bare);
  const whole = [...groups.values()].filter((g) => g.every(bare)).length;
  const part = [...groups.values()].filter((g) => !g.every(bare)).flat().filter(bare).length;
  const out: Task[] = [...tasks];
  if (worst.length > 0) out.push({ kind: "promo", good: deals("good"), weak: deals("weak"), bad: deals("bad"), unknown: deals("unknown") });
  // Tannarxlar asosan yozilmagan do'konda qolgan maslahatlar ham ishlamaydi, shuning uchun u birinchi turadi.
  if (cost > 0) out.splice(cost * 2 > groups.size ? 0 : out.length, 0, { kind: "cost", count: whole, part });
  return out;
}
