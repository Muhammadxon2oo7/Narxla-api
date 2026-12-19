import type { Som } from "@/core/money";
import type { PriceChange, PriceDay, Product, Rival, SalesDay, User } from "@/db/repo";
import type { Translator } from "@/i18n";
import type { MarketPack } from "@/market";
import type { Rates } from "@/market/cbu";
import type { BoardView } from "@/server/board";
import type { KinView } from "@/server/kin";
import type { Demand, OfferView } from "@/server/offers";
import type { MetricId } from "./metrics";

export const MODULE_IDS = ["omil", "orin", "talab", "ozgarish", "aksiya", "eski-narx", "xarid", "import", "yangi", "qoldiq", "foyda", "pul", "hafta", "kurs"] as const;
export type ModuleId = (typeof MODULE_IDS)[number];
export const isModule = (v: unknown): v is ModuleId => MODULE_IDS.includes(v as ModuleId);
/** Ro'yxatda savollar shu uch guruhda turadi. */
export const GROUPS = { market: ["omil", "orin", "talab", "ozgarish", "aksiya", "eski-narx"], goods: ["xarid", "import", "yangi", "qoldiq"], money: ["foyda", "pul", "hafta", "kurs"] } as const satisfies Record<string, readonly ModuleId[]>;

export type Tone = "loss" | "attention" | "ok";
export type Confidence = "high" | "medium" | "low";
export type Cell = number | string | null;
export interface Row {
  id: string;
  /** Do'kondagi tovar bo'lsa, o'z sahifasi. */
  product: number | null;
  /** Tashqi manba bo'lsa, o'qilgan sahifa. */
  url: string | null;
  title: string;
  note: string | null;
  tone: Tone | null;
  cells: Partial<Record<MetricId, Cell>>;
}
/** 30 kunlik ta'sir. gain: yutish mumkin, risk: xavf ostidagi pul, cost: ketayotgan pul. */
export interface Impact { kind: "gain" | "risk" | "cost"; low: Som; high: Som }
/** Modul so'raydigan qiymat. Manzilda turadi, shuning uchun havolani saqlasa bo'ladi. */
export interface Field { id: string; label: string; kind: "number" | "choice"; value: string; options?: { value: string; label: string }[]; hint?: string }

export interface Result {
  id: ModuleId;
  /** Savolga bitta gapli javob. */
  headline: string;
  impact: Impact | null;
  columns: MetricId[];
  rows: Row[];
  /** Manbalar reestridagi raqamlar. */
  sources: string[];
  /** Ma'lumotning o'zi qachongi: ISO vaqt yoki kun. */
  asOf: string | null;
  confidence: Confidence;
  assumptions: string[];
  /** Jadval bo'sh bo'lsa, nega va nima qilish kerak. */
  empty: string | null;
  /** Nima yozilsa javob chiqadi: sahifada shunga olib boradigan tugma turadi. */
  ask?: "cost";
  fields?: Field[];
}
/** Do'konlarda ko'rilgan, lekin sotuvchida yo'q tovar. */
export interface NearOffer { id: number; source: string; title: string; url: string; price: Som; seen_at: string }

export interface Context {
  user: User;
  products: Product[];
  history: (id: number) => PriceDay[];
  changes: PriceChange[];
  sales: SalesDay[];
  read: { shop_id: number; day: string }[];
  rivals: Rival[];
  offers: (p: Product) => OfferView[];
  /** Raqobatchi sahifasida yozilgan buyurtma, haftalik xaridor va reyting. */
  demand: (r: Rival) => Demand | null;
  /** Shu bo'limdagi o'xshash tovarlar bilan solishtiruv. */
  kin: (p: Product) => KinView | null;
  near: (brands: string[]) => NearOffer[];
  market: MarketPack;
  rates: Rates;
  now: Date;
  params: Record<string, string>;
  t: Translator;
  /** Hamma tovarning hisobi va tavsiyasi, bir marta chiqarilgan. */
  view: BoardView;
}
export interface Module { id: ModuleId; run(c: Context): Result }
