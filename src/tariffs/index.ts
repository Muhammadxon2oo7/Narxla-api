import commission20261019 from "../../data/tariffs/uzum-commission-2026-10-19.json";
import fees20260601 from "../../data/tariffs/uzum-fees-2026-06-01.json";
import tax20260101 from "../../data/tariffs/tax-2026-01-01.json";
import type { Bp, Som } from "@/core/money";
import { logisticsFrom, type FeePack } from "./fees";

export type Scheme = "fbo" | "fbs" | "dbs";
export type TaxRegime = "yatt" | "self" | "company" | "unknown";
export type PayoutKey = "biweekly" | "weekly" | "daily" | "urgent";

export interface SourceNote {
  source: string;
  effectiveFrom: string;
  checkedOn: string;
}

export interface Category {
  id: number;
  /** Uzum kabinetidagi nomi, yuqoridan pastga. */
  path: string[];
  rates: Record<Scheme, Bp | null>;
}

interface CommissionFile extends SourceNote {
  names: string[];
  categories: (number | number[] | null)[][];
}

/** Yangi tarif chiqsa, fayl shu ro'yxatga qo'shiladi; hisob o'z sanasidagi versiyani oladi. */
const COMMISSIONS = [commission20261019 as unknown as CommissionFile];
const FEES = [fees20260601];
const TAXES = [tax20260101];

export function versionFor<T extends SourceNote>(versions: T[], day: string): T {
  const sorted = [...versions].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  return sorted.find((v) => v.effectiveFrom <= day) ?? sorted[sorted.length - 1]!;
}

const note = ({ source, effectiveFrom, checkedOn }: SourceNote): SourceNote => ({ source, effectiveFrom, checkedOn });
export const tashkentDay = (now = new Date()): string => new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

const decoded = new Map<CommissionFile, Map<number, Category>>();
function decode(file: CommissionFile): Map<number, Category> {
  let map = decoded.get(file);
  if (!map) {
    map = new Map(
      file.categories.map((c) => {
        const [id, path, fbo, fbs, dbs] = c as [number, number[], Bp | null, Bp | null, Bp | null];
        return [id, { id, path: path.map((n) => file.names[n]!), rates: { fbo, fbs, dbs } }];
      }),
    );
    decoded.set(file, map);
  }
  return map;
}

export function categories(day = tashkentDay()): Category[] {
  return [...decode(versionFor(COMMISSIONS, day)).values()];
}
export function category(id: number, day = tashkentDay()): Category | null {
  return decode(versionFor(COMMISSIONS, day)).get(id) ?? null;
}
export const commissionSource = (day = tashkentDay()) => note(versionFor(COMMISSIONS, day));

/** Uzum yetkazish puli. Hajm litrga yuqoriga yaxlitlanadi; o'lcham yo'q bo'lsa (null) eng yuqori haq. */
export const logisticsFee = (litres: number | null, day = tashkentDay()): Som => logisticsFrom(versionFor(FEES, day).logistics, litres);

export const feesSource = (day = tashkentDay()) => note(versionFor(FEES, day));
export const payoutFees = (day = tashkentDay()) => versionFor(FEES, day).payout as { key: PayoutKey; fee: Bp }[];

export function taxRate(regime: TaxRegime, day = tashkentDay()): Bp {
  return versionFor(TAXES, day).regimes.find((r) => r.key === regime)!.rate;
}
export const taxSource = (day = tashkentDay()) => note(versionFor(TAXES, day));

export function feePack(day = tashkentDay()): FeePack {
  const regimes: TaxRegime[] = ["yatt", "self", "company", "unknown"];
  return {
    logistics: versionFor(FEES, day).logistics,
    payout: payoutFees(day),
    tax: Object.fromEntries(regimes.map((r) => [r, taxRate(r, day)])) as FeePack["tax"],
    sources: { commission: commissionSource(day), fees: feesSource(day), tax: taxSource(day) },
  };
}
export { litresOf } from "./fees";
