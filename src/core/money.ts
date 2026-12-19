/**
 * Pul va foiz uchun aniq arifmetika.
 *
 * Pul butun so'mda, foiz "bazis punkt"da (1% = 100 bp) saqlanadi.
 * Oraliq hisob BigInt kasrlarda yuradi, suzuvchi nuqta hech qayerda ishlatilmaydi.
 */

/** Butun so'm. */
export type Som = number;
/** Bazis punkt: 25,5% = 2550. */
export type Bp = number;

export const BP = 10_000;
/** Narx qadami: hamma tavsiya shu qadamga yaxlitlanadi. */
export const PRICE_STEP: Som = 100;
/** Uzum API qabul qiladigan narxning yuqori chegarasi. */
export const MAX_SOM: Som = 999_999_000;

export class InputError extends Error {
  constructor(
    readonly field: string,
    readonly reason: "not_integer" | "negative" | "too_large",
  ) {
    super(`${field}: ${reason}`);
    this.name = "InputError";
  }
}

export function assertSom(field: string, value: number): void {
  if (!Number.isSafeInteger(value)) throw new InputError(field, "not_integer");
  if (value < 0) throw new InputError(field, "negative");
  if (value > MAX_SOM) throw new InputError(field, "too_large");
}

export function assertBp(field: string, value: number, max = BP): void {
  if (!Number.isSafeInteger(value)) throw new InputError(field, "not_integer");
  if (value < 0) throw new InputError(field, "negative");
  if (value > max) throw new InputError(field, "too_large");
}

/** Maxraji doim musbat bo'lgan aniq kasr. */
export class Frac {
  private constructor(
    readonly n: bigint,
    readonly d: bigint,
  ) {}

  static of(n: number | bigint, d: number | bigint = 1): Frac {
    const den = BigInt(d);
    if (den === 0n) throw new RangeError("Frac: maxraj nol");
    const num = BigInt(n);
    return den < 0n ? new Frac(-num, -den) : new Frac(num, den);
  }

  add(o: Frac): Frac {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Frac): Frac {
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Frac): Frac {
    return new Frac(this.n * o.n, this.d * o.d);
  }
  div(o: Frac): Frac {
    if (o.n === 0n) throw new RangeError("Frac: nolga bo'lish");
    return Frac.of(this.n * o.d, this.d * o.n);
  }
  cmp(o: Frac): -1 | 0 | 1 {
    const x = this.n * o.d - o.n * this.d;
    return x < 0n ? -1 : x > 0n ? 1 : 0;
  }
  get sign(): -1 | 0 | 1 {
    return this.n < 0n ? -1 : this.n > 0n ? 1 : 0;
  }
  /** Pastga yaxlitlash (manfiy sonlarda ham pastga). */
  floor(): number {
    const q = this.n / this.d;
    return Number(this.n % this.d !== 0n && this.n < 0n ? q - 1n : q);
  }
  ceil(): number {
    const q = this.n / this.d;
    return Number(this.n % this.d !== 0n && this.n > 0n ? q + 1n : q);
  }
}

export const ZERO = Frac.of(0);

/** Narxni qadamga yuqoriga yaxlitlaydi: "kamida" degan javoblar uchun. */
export function ceilToStep(value: Frac, step = PRICE_STEP): Som {
  return value.div(Frac.of(step)).ceil() * step;
}

/** Narxni qadamga pastga yaxlitlaydi: "ko'pi bilan" degan javoblar uchun. */
export function floorToStep(value: Frac, step = PRICE_STEP): Som {
  return value.div(Frac.of(step)).floor() * step;
}

/**
 * Kasr qismlarni butun so'mga shunday taqsimlaydiki, yig'indisi `total` ga aynan teng bo'ladi.
 * Ro'yxatdagi raqamlarni qo'shib ko'rgan odam farq topmasligi uchun kerak.
 */
export function allocate(parts: Frac[], total: number): number[] {
  const floors = parts.map((p) => p.floor());
  let rest = total - floors.reduce((a, b) => a + b, 0);
  const order = parts
    .map((p, i) => ({ i, frac: p.sub(Frac.of(floors[i]!)) }))
    .filter((x) => parts[x.i]!.sign !== 0)
    .sort((a, b) => b.frac.cmp(a.frac) || a.i - b.i);
  const out = [...floors];
  for (let j = 0; rest > 0 && order.length > 0; j = (j + 1) % order.length, rest--) {
    out[order[j]!.i]! += 1;
  }
  return out;
}
