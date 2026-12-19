import { advisedPrice, type Advice } from "@/core/advice";
import { ASSUMED_LITRES } from "@/core/form";
import type { Som } from "@/core/money";
import { logisticsFee } from "@/tariffs";
import type { BoardView, ItemView } from "./board";

/**
 * "Nima qilish kerak": do'kondagi hamma tekshiruvdan bitta qisqa ro'yxat.
 * Bitta tovarga bitta ish, turlari birlashtiriladi. Tepada eng ko'p pul yo'qotayotgani.
 */
export type Task =
  | { kind: "size" | "loss" | "rival" | "check" | "thin"; id: number; title: string; variant: string | null; count: number; sold: number | null; price: Som; profit: Som; floor: Som | null; to: Som | null; gain: Som | null; rival: Som | null; weight: number }
  | { kind: "promo"; good: number; bad: number; unknown: number }
  | { kind: "cost"; /** Birorta ham turi yozilmagan tovarlar. */ count: number; /** Qolgan tovarlardagi yozilmagan turlar. */ part: number };
type ItemTask = Extract<Task, { id: number }>;

const RANK = { size: 0, loss: 0, check: 1, rival: 2, thin: 3 } as const;
/** O'lcham yozilsa, haq qanchaga tushishi: hajmi noma'lum, shuning uchun taxminiy hajm bilan. */
export const sizeFees = () => ({ now: logisticsFee(null), after: logisticsFee(ASSUMED_LITRES) });

function taskOf(i: ItemView, advice: Advice | undefined): ItemTask | null {
  const sold = i.sold30 ?? 0;
  const base = { id: i.id, title: i.title, variant: i.variant, count: 1, sold: i.sold30, price: i.price, profit: i.result?.profit ?? 0, floor: i.floor, to: null, gain: null, rival: null };
  if (i.noSize) {
    const { now, after } = sizeFees();
    return { ...base, kind: "size", weight: (now - after) * Math.max(sold, 1) };
  }
  if (!i.result) return null;
  if (advice?.kind === "ask") return { ...base, kind: "check", rival: advice.rival, weight: sold };
  // Sotilayotgan tovar doim sotilmayotganidan oldin turadi: pul o'shandan ketyapti.
  if (i.state === "loss") return { ...base, kind: "loss", to: i.suggested?.price ?? i.floor, weight: -i.result.profit * (sold || 0.001) };
  // Ko'tarish ham, tushirish ham mumkin: ikkalasi ham tanlangan qoidadan chiqadi.
  if (advice?.kind === "move" && advice.rival !== null) return { ...base, kind: "rival", to: advisedPrice(advice), gain: advice.profit, rival: advice.rival, weight: sold };
  if (i.state === "attention" && i.suggested && i.suggested.price > i.price) return { ...base, kind: "thin", to: i.suggested.price, weight: sold };
  return null;
}

export function todo(view: BoardView, advices: Map<number, { advice: Advice }>): Task[] {
  const items = view.items.flatMap((i) => taskOf(i, advices.get(i.id)?.advice) ?? []);
  const groupOf = new Map(view.items.map((i) => [i.id, i.group]));
  const tasks = [...Map.groupBy(items, (x) => `${x.kind}:${groupOf.get(x.id)}`).values()]
    .map((same): ItemTask => ({ ...same.reduce((a, b) => (b.weight > a.weight ? b : a)), count: same.length, sold: same.every((x) => x.sold === null) ? null : same.reduce((s, x) => s + (x.sold ?? 0), 0), weight: same.reduce((s, x) => s + x.weight, 0) }))
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.weight - a.weight || a.id - b.id);

  const groups = Map.groupBy(view.items, (i) => i.group);
  const count = (test: (i: ItemView) => boolean) => [...groups.values()].filter((g) => g.some(test)).length;
  const offered = (i: ItemView) => i.promo !== null && !i.promo.joined;
  const promo = count(offered);
  const bad = count((i) => offered(i) && i.promo!.state === "loss");
  const unknown = count((i) => offered(i) && i.promo!.state === null);
  const bare = (i: ItemView) => i.missing.includes("cost");
  const cost = count(bare);
  const whole = [...groups.values()].filter((g) => g.every(bare)).length;
  const part = [...groups.values()].filter((g) => !g.every(bare)).flat().filter(bare).length;
  const out: Task[] = [...tasks];
  if (promo > 0) out.push({ kind: "promo", good: promo - bad - unknown, bad, unknown });
  // Tannarxlar asosan yozilmagan do'konda qolgan maslahatlar ham ishlamaydi, shuning uchun u birinchi turadi.
  if (cost > 0) out.splice(cost * 2 > groups.size ? 0 : out.length, 0, { kind: "cost", count: whole, part });
  return out;
}
