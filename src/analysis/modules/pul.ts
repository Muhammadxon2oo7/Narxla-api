import { num } from "@/i18n/format";
import { feesSource, payoutFees, type PayoutKey } from "@/tariffs";
import { atMost, inputsOf, none, rough } from "../shared";
import type { Module } from "../types";

/** Pul o'rtacha necha kun kutadi: davrning yarmi. */
const WAIT: Record<PayoutKey, number> = { biweekly: 7, weekly: 3.5, daily: 1, urgent: 0 };
/** Pulni tezroq olish qanchaga tushadi. Faqat Uzum: boshqa marketlarning shartini bilmaymiz. */
export const pul: Module = {
  id: "pul",
  run(c) {
    const { t } = c;
    const columns = ["fee", "wait", "fee30", "monthly"] as const;
    const base = c.products.filter((p) => p.marketplace === "uzum" && p.sold30).reduce((s, p) => {
      const i = inputsOf(c, { ...p, cost: p.cost ?? 0 });
      return i ? s + (p.price - Math.round((p.price * i.commission) / 10_000) - i.logistics) * p.sold30! : s;
    }, 0);
    if (!c.products.some((p) => p.marketplace === "uzum")) return none(c, { id: "pul", columns: [...columns], headline: t("an.pul.none"), empty: t("an.pul.empty"), sources: ["fees"] });
    const fees = payoutFees();
    const now = fees.find((f) => f.key === c.user.payout)!;
    const of = (fee: number) => (base > 0 ? Math.round((base * fee) / 10_000) : null);
    return {
      id: "pul", columns: [...columns],
      headline: now.fee === 0 ? t("an.pul.free") : base > 0 ? t("an.pul.pays", { sum: t.som(rough(of(now.fee)!)), p: now.fee / 100 }) : t("an.pul.fee", { p: String(now.fee / 100).replace(".", ",") }),
      impact: now.fee > 0 && base > 0 ? atMost("cost", of(now.fee)!) : null,
      rows: fees.map((f) => ({
        id: f.key, product: null, url: null, title: t(`an.pul.k.${f.key}`), note: f.key === now.key ? t("an.pul.now") : null, tone: null,
        // Kutish qisqargan kunlar uchun to'lov bir oyga aylantirilsa, uni qarz foizi bilan solishtirsa bo'ladi.
        cells: { fee: f.fee, wait: Math.ceil(WAIT[f.key]), fee30: of(f.fee), monthly: f.fee === 0 ? null : Math.round((f.fee * 30) / (WAIT.biweekly - WAIT[f.key]) / 10) * 10 },
      })),
      sources: ["fees", ...(base > 0 ? ["uzum-api"] : [])],
      asOf: feesSource().checkedOn,
      confidence: base > 0 ? "high" : "medium",
      assumptions: [t("an.pul.a1"), ...(base > 0 ? [t("an.pul.a2", { sum: num(rough(base)) })] : [t("an.pul.a3")])],
      empty: null,
    };
  },
};
