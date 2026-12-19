import { MAX_SOM, allocate, assertBp, assertSom, BP, ceilToStep, floorToStep, Frac, ZERO, type Bp, type Som } from "./money";

/**
 * Bitta sotilgan (qaytmagan) tovar uchun kirish qiymatlari.
 * Formulalar isboti: docs/hisob.md
 */
export interface CostInputs {
  /** Tovar qanchaga tushgan, yetkazib kelish bilan. */
  cost: Som;
  /** Uzum komissiyasi. */
  commission: Bp;
  /** Uzum yetkazish puli, bitta tovarga. */
  logistics: Som;
  /** Reklama, sotuv narxidan ulush. */
  ads: Bp;
  /** Aylanma solig'i. */
  tax: Bp;
  /** 100 ta jo'natilgandan nechtasi qaytadi. */
  returns: Bp;
  /** Bitta qaytish sotuvchiga qanchaga tushadi. */
  returnCost: Som;
  /** Qaytganlarning qancha qismini qayta sotib bo'lmaydi. */
  unsellable: Bp;
  /** Pulni yechish to'lovi: 0, 1, 1,5 yoki 2,5%. */
  payoutFee: Bp;
  /** Qadoq, saqlash va boshqa xarajat, bitta tovarga. */
  other: Som;
  /** Tovarga tikilgan pulning oylik narxi (qarz foizi bo'lsa). */
  capitalMonthly: Bp;
  /** Tovar olingandan pul qo'lga tekkuncha necha kun. */
  capitalDays: number;
}

export const LIMITS = { returnsMax: 9_000, capitalDaysMax: 720 } as const;

export const COST_KEYS = [
  "goods",
  "commission",
  "logistics",
  "ads",
  "tax",
  "returns",
  "payout",
  "capital",
  "other",
] as const;
export type CostKey = (typeof COST_KEYS)[number];

export interface Breakdown {
  price: Som;
  /** Sizga qoladi. Manfiy bo'lsa, har sotuvda shuncha zarar. */
  profit: Som;
  /** Foyda narxdan necha bp, pastga yaxlitlangan. */
  margin: Bp;
  /** Narx aynan shu qismlarga bo'linadi: yig'indi + foyda = narx. */
  parts: Record<CostKey, Som>;
}

export type PriceResult = { ok: true; price: Som } | { ok: false; reason: "percent_too_high" | "price_too_high" };

function validate(i: CostInputs): void {
  assertSom("cost", i.cost);
  assertSom("logistics", i.logistics);
  assertSom("returnCost", i.returnCost);
  assertSom("other", i.other);
  assertBp("commission", i.commission);
  assertBp("ads", i.ads);
  assertBp("tax", i.tax);
  assertBp("returns", i.returns, LIMITS.returnsMax);
  assertBp("unsellable", i.unsellable);
  assertBp("payoutFee", i.payoutFee);
  assertBp("capitalMonthly", i.capitalMonthly);
  assertBp("capitalDays", i.capitalDays, LIMITS.capitalDaysMax);
}

const bp = (v: Bp) => Frac.of(v, BP);

/** Bitta qolgan sotuvga to'g'ri keladigan qaytishlar soni: r / (1 − r). */
const returnsPerSale = (i: CostInputs) => Frac.of(i.returns, BP - i.returns);

/** Narxga bog'liq ulush: narxning qancha qismi sotuvchida qoladi. */
function keepShare(i: CostInputs): Frac {
  const afterCommission = Frac.of(BP - i.commission, BP);
  const afterPayout = Frac.of(BP - i.payoutFee, BP);
  return afterCommission.mul(afterPayout).sub(bp(i.ads)).sub(bp(i.tax));
}

/** Tannarxning har so'miga to'g'ri keladigan qo'shimcha: yaroqsiz qaytish va pulning band turishi. */
function costFactor(i: CostInputs): Frac {
  return Frac.of(1)
    .add(returnsPerSale(i).mul(bp(i.unsellable)))
    .add(Frac.of(i.capitalMonthly * i.capitalDays, BP * 30));
}

/** Narxga bog'liq bo'lmagan xarajat, tannarxdan tashqari. */
function fixedWithoutCost(i: CostInputs): Frac {
  return Frac.of(i.logistics)
    .mul(Frac.of(BP - i.payoutFee, BP))
    .add(Frac.of(i.other))
    .add(returnsPerSale(i).mul(Frac.of(i.returnCost)));
}

const fixedCosts = (i: CostInputs) => Frac.of(i.cost).mul(costFactor(i)).add(fixedWithoutCost(i));

/** Aniq foyda (kasr), yaxlitlanmagan. */
export function exactProfit(i: CostInputs, price: Som): Frac {
  return Frac.of(price).mul(keepShare(i)).sub(fixedCosts(i));
}

export function breakdown(i: CostInputs, price: Som): Breakdown {
  validate(i);
  assertSom("price", price);
  const P = Frac.of(price);
  const commission = P.mul(bp(i.commission));
  const payoutBase = P.sub(commission).sub(Frac.of(i.logistics));
  const payout = payoutBase.mul(bp(i.payoutFee));
  const rho = returnsPerSale(i);
  const exact: Record<CostKey, Frac> = {
    goods: Frac.of(i.cost),
    commission,
    logistics: Frac.of(i.logistics),
    ads: P.mul(bp(i.ads)),
    tax: P.mul(bp(i.tax)),
    returns: rho.mul(Frac.of(i.returnCost).add(Frac.of(i.cost).mul(bp(i.unsellable)))),
    // Narx yetkazish pulidan ham past bo'lsa, yechiladigan pul yo'q: foyda formulasi bilan bir xil bo'lishi uchun manfiy qoladi.
    payout,
    capital: Frac.of(i.cost).mul(Frac.of(i.capitalMonthly * i.capitalDays, BP * 30)),
    other: Frac.of(i.other),
  };
  const profit = exactProfit(i, price).floor();
  const values = allocate(
    COST_KEYS.map((k) => exact[k]),
    price - profit,
  );
  const parts = Object.fromEntries(COST_KEYS.map((k, n) => [k, values[n]!])) as Record<CostKey, Som>;
  const margin = price === 0 ? 0 : Frac.of(profit, price).mul(Frac.of(BP)).floor();
  return { price, profit, margin, parts };
}

function priceFor(i: CostInputs, targetMargin: Bp): PriceResult {
  const share = keepShare(i).sub(bp(targetMargin));
  if (share.sign <= 0) return { ok: false, reason: "percent_too_high" };
  const price = ceilToStep(fixedCosts(i).div(share));
  if (price > MAX_SOM) return { ok: false, reason: "price_too_high" };
  return { ok: true, price };
}

/** Eng past narx: bundan arzon sotilsa, zarar. */
export function floorPrice(i: CostInputs): PriceResult {
  validate(i);
  return priceFor(i, 0);
}

/** Kerakli foyda ulushini beradigan eng arzon narx. */
export function priceForMargin(i: CostInputs, margin: Bp): PriceResult {
  validate(i);
  assertBp("margin", margin);
  return priceFor(i, margin);
}

/** Teskari savol: shu narxda sotish uchun tovarni ko'pi bilan qanchaga olish mumkin. */
export function maxCost(i: Omit<CostInputs, "cost">, price: Som, margin: Bp): Som | null {
  const full: CostInputs = { ...i, cost: 0 };
  validate(full);
  assertSom("price", price);
  assertBp("margin", margin);
  const left = Frac.of(price).mul(keepShare(full).sub(bp(margin))).sub(fixedWithoutCost(full));
  if (left.cmp(ZERO) <= 0) return null;
  const value = floorToStep(left.div(costFactor(full)));
  return value > 0 ? value : null;
}
