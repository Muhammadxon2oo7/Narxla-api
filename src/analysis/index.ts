import type { Product } from "@/db/repo";
import { board } from "@/server/board";
import { adviceMap } from "@/server/watch";
import { aksiya } from "./modules/aksiya";
import { eskiNarx } from "./modules/eski-narx";
import { foyda } from "./modules/foyda";
import { hafta } from "./modules/hafta";
import { chetdan } from "./modules/import";
import { kurs } from "./modules/kurs";
import { omil } from "./modules/omil";
import { orin } from "./modules/orin";
import { ozgarish } from "./modules/ozgarish";
import { pul } from "./modules/pul";
import { qoldiq } from "./modules/qoldiq";
import { talab } from "./modules/talab";
import { xarid } from "./modules/xarid";
import { yangi } from "./modules/yangi";
import type { OfferView } from "@/server/offers";
import { goods } from "./shared";
import type { Context, Module, ModuleId, Result } from "./types";

export * from "./types";
/** Yangi tahlil qo'shish: modul yoziladi, MODULE_IDS va GROUPS ga raqami, shu ro'yxatga o'zi qo'shiladi. Qo'llanma: docs/tahlil.md */
export const MODULES: readonly Module[] = [omil, orin, talab, ozgarish, aksiya, eskiNarx, xarid, chetdan, yangi, qoldiq, foyda, pul, hafta, kurs];

export function context(src: Omit<Context, "view" | "offers" | "demand" | "kin"> & { offers: (p: Product) => OfferView[]; demand?: Context["demand"]; kin?: Context["kin"] }): Context {
  const seen = new Map<number, OfferView[]>();
  return {
    ...src,
    demand: src.demand ?? (() => null),
    kin: src.kin ?? (() => null),
    offers: (p) => seen.get(p.id) ?? seen.set(p.id, src.offers(p)).get(p.id)!,
    view: board(src.user, src.products, src.history, adviceMap(src.user, src.products, src.rivals, src.changes, src.now, src.kin), src.now),
  };
}
export function run(id: ModuleId, c: Context): Result {
  const r = MODULES.find((m) => m.id === id)!.run(c);
  // Javobda tovarlar sanaladi, jadvalda esa har turi alohida qator: ikki son farq qilsa, sababi yoziladi.
  const ids = r.rows.flatMap((x) => x.product ?? []);
  return goods(c, ids) < new Set(ids).size ? { ...r, assumptions: [...r.assumptions, c.t("an.variants")] } : r;
}

/** Ro'yxat uchun qisqasi: jadvalning o'zi yuborilmaydi. */
export type Brief = Pick<Result, "id" | "headline" | "impact" | "confidence" | "asOf"> & { count: number };
export const briefs = (c: Context): Brief[] => MODULES.map((m) => { const { id, headline, impact, confidence, asOf, rows } = m.run(c); return { id, headline, impact, confidence, asOf, count: rows.length }; });
