import { createHash } from "node:crypto";
import type { z } from "zod";
import { installUzumGuard } from "./guard";
import { assertReadOnly, pathOf, UZUM_ORIGIN } from "./routes";
import { ProductsResponse, SalesResponse, ShopsResponse, type UzumProduct, type UzumShop, type UzumSoldSku } from "./schema";

/**
 * Uzum o'qish mijozi.
 *
 * Metod parametri yo'q, tana parametri yo'q, "yuborish" funksiyasi yo'q. Tashqariga faqat uchta o'qish amali chiqadi.
 */
export type UzumErrorKind =
  | "bad_key" // 401, 403: kalit noto'g'ri yoki do'konga ruxsati yo'q
  | "rate_limited" // 429 yoki kunlik limit tugagan
  | "unavailable" // tarmoq uzilgan, 5xx, vaqt tugagan
  | "changed"; // javob shakli kutilgandek emas

export class UzumError extends Error {
  constructor(
    readonly kind: UzumErrorKind,
    /** Qayta urinishgacha kutish, ms. */
    readonly retryAfterMs: number | null = null,
    readonly status: number | null = null,
  ) {
    super(`uzum: ${kind}${status ? ` (${status})` : ""}`);
    this.name = "UzumError";
  }
}

export interface UzumReader {
  shops(): Promise<UzumShop[]>;
  products(shopId: number): Promise<UzumProduct[]>;
  /** Shu oraliqdagi sotuvlar, SKU bo'yicha yig'ilgan. Xaridor haqida hech narsa o'qilmaydi. */
  sales(shopId: number, from: Date, to: Date): Promise<UzumSoldSku[]>;
}

export interface ReaderOptions {
  /** Testlar uchun: tarmoq o'rniga tayyor javob. */
  transport?: (url: URL, headers: Record<string, string>, signal: AbortSignal) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  /** So'rovlar orasidagi eng kam tanaffus. Uzum bitta kalitga sekundiga 2 ta so'rov beradi. */
  minGapMs?: number;
  maxAttempts?: number;
  /** Testlar uchun: alohida navbat. Odatda bitta kalitning hamma o'quvchilari bitta navbatda turadi. */
  lane?: Lane;
  now?: () => number;
}

/**
 * Sotuvchining do'koni haqiqiy, uni so'rov bilan to'ldirib blokka tushirib qo'yish mumkin emas.
 * Uzum bitta kalitga sekundiga 2 ta va kuniga 100 000 ta so'rov beradi. Biz undan ancha pastda yuramiz:
 * sekundiga 1 ta, kuniga 2 000 ta. Uzum bir marta "ko'p" desa, shu kalit bilan bir soat hech narsa so'ralmaydi.
 */
export const DAY_CAP = 2_000;
const REST_MS = 3_600_000;
export interface Lane {
  chain: Promise<unknown>;
  pause: number;
  day: number;
  used: number;
  restUntil: number;
}
export const newLane = (): Lane => ({ chain: Promise.resolve(), pause: 0, day: 0, used: 0, restUntil: 0 });
const lanes = new Map<string, Lane>();
/** Kalitning o'zi emas, izi bo'yicha: bir kalitda bir necha do'kon bo'lsa ham navbat bitta. */
function laneOf(apiKey: string): Lane {
  const id = createHash("sha256").update(apiKey).digest("hex");
  const found = lanes.get(id) ?? newLane();
  lanes.set(id, found);
  return found;
}

const PAGE = 50;
const MAX_PAGES = 200;
const TIMEOUT_MS = 20_000;
const MAX_WAIT_MS = 60_000;

const defaultTransport: NonNullable<ReaderOptions["transport"]> = (url, headers, signal) =>
  fetch(url, { method: "GET", headers, signal, redirect: "error", cache: "no-store" });

const seconds = (value: string | null): number | null => {
  const n = Number(value);
  return value !== null && Number.isFinite(n) && n >= 0 ? n * 1000 : null;
};

export function createUzumReader(apiKey: string, options: ReaderOptions = {}): UzumReader {
  installUzumGuard();
  const { transport = defaultTransport, minGapMs = 1_000, maxAttempts = 4, now = Date.now } = options;
  const lane = options.lane ?? laneOf(apiKey);
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  async function once<T>(url: URL, schema: z.ZodType<T>): Promise<T> {
    assertReadOnly("GET", url, false);
    if (lane.pause > 0) await sleep(lane.pause);
    const today = Math.floor(now() / 86_400_000);
    if (lane.day !== today) [lane.day, lane.used] = [today, 0];
    if (now() < lane.restUntil || lane.used >= DAY_CAP) throw new UzumError("rate_limited");
    lane.used++;
    let response: Response;
    try {
      response = await transport(url, { Authorization: apiKey, Accept: "application/json" }, AbortSignal.timeout(TIMEOUT_MS));
    } catch {
      // Asl xato matnida sarlavhalar bo'lishi mumkin, shuning uchun u yuqoriga uzatilmaydi.
      throw new UzumError("unavailable");
    }
    const left = Number(response.headers.get("x-ratelimit-remaining") ?? Number.NaN);
    lane.pause = left <= 1 ? Math.max(minGapMs, 2_000) : minGapMs;
    if (response.status === 401 || response.status === 403) throw new UzumError("bad_key", null, response.status);
    if (response.status === 429) {
      const dayLeft = response.headers.get("x-ratelimit-remaining-per-day");
      throw new UzumError("rate_limited", dayLeft === "0" ? null : (seconds(response.headers.get("retry-after")) ?? 5_000), 429);
    }
    if (!response.ok) throw new UzumError("unavailable", null, response.status);
    const body: unknown = await response.json().catch(() => undefined);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new UzumError("changed", null, response.status);
    return parsed.data;
  }

  async function read<T>(url: URL, schema: z.ZodType<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await once(url, schema);
      } catch (e) {
        if (!(e instanceof UzumError)) throw e;
        const dayLimitGone = e.kind === "rate_limited" && e.retryAfterMs === null;
        if (e.kind === "rate_limited" && (dayLimitGone || attempt >= maxAttempts)) lane.restUntil = Math.max(lane.restUntil, now() + REST_MS);
        if (e.kind === "bad_key" || e.kind === "changed" || dayLimitGone || attempt >= maxAttempts) throw e;
        const wait = e.retryAfterMs ?? 1_000 * 2 ** (attempt - 1);
        if (wait > MAX_WAIT_MS) throw e;
        await sleep(wait + Math.floor(Math.random() * 250));
      }
    }
  }

  const queued = <T>(url: URL, schema: z.ZodType<T>): Promise<T> => {
    const next = lane.chain.then(() => read(url, schema));
    lane.chain = next.catch(() => undefined);
    return next;
  };

  const at = (path: string, params: Record<string, string | number | boolean> = {}) => {
    const url = new URL(path, UZUM_ORIGIN);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    return url;
  };

  async function pages<R, T>(make: (page: number) => URL, schema: z.ZodType<R>, pick: (r: R) => { items: T[]; total: number | null }) {
    const all: T[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const { items, total } = pick(await queued(make(page), schema));
      all.push(...items);
      if (items.length === 0 || items.length < PAGE || (total !== null && all.length >= total)) break;
    }
    return all;
  }

  return Object.freeze({
    shops: () => queued(at(pathOf.shops()), ShopsResponse),
    products: (shopId: number) =>
      pages(
        (page) => at(pathOf.products(shopId), { page, size: PAGE, filter: "ALL", sortBy: "ID", order: "ASC" }),
        ProductsResponse,
        (r) => ({ items: r.productList, total: r.totalProductsAmount }),
      ),
    sales: async (shopId: number, from: Date, to: Date) =>
      (await pages(
        (page) => at(pathOf.orders(), { page, size: PAGE, group: true, dateFrom: from.getTime(), dateTo: to.getTime(), shopIds: shopId }),
        SalesResponse,
        (r) => ({ items: r.orderItems, total: r.totalElements }),
      )).flatMap((p) => p.items),
  });
}
