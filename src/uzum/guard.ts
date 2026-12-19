import { syncBuiltinESMExports } from "node:module";
import http from "node:http";
import http2 from "node:http2";
import https from "node:https";
import { assertReadOnly, ReadOnlyViolation, UZUM_ORIGIN } from "./routes";

/**
 * Ikkinchi, mustaqil to'siq: butun jarayon bo'yicha.
 *
 * Mijoz qatlamini kimdir chetlab o'tib, to'g'ridan-to'g'ri `fetch` yoki `node:https` chaqirsa ham,
 * Uzum domeniga o'qishdan boshqa so'rov chiqmaydi.
 */
const HOST = /(^|\.)uzum\.(uz|com)$/i;
const MARK = Symbol.for("narxla.uzum.guard");

const isUzum = (host: string) => HOST.test(host.replace(/\.$/, ""));

type Fetch = typeof globalThis.fetch;
const guarded = new WeakSet<Fetch>();

function guardFetch(real: Fetch): Fetch {
  if (guarded.has(real)) return real;
  const safe = function guardedFetch(input: RequestInfo | URL, init?: RequestInit) {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input));
    if (!isUzum(url.hostname)) return real(input, init);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    const hasBody = (init?.body ?? request?.body ?? null) !== null;
    try {
      assertReadOnly(method, url, hasBody, [...new Headers(init?.headers ?? request?.headers).keys()]);
    } catch (e) {
      return Promise.reject(e);
    }
    // Boshqa manzilga yo'naltirish kalitni begona serverga olib ketishi mumkin.
    return real(input, { ...init, redirect: "error" });
  } as Fetch;
  guarded.add(safe);
  return safe;
}

const hostIn = (value: unknown): string => {
  if (value instanceof URL) return value.hostname;
  if (typeof value === "string") return URL.canParse(value) ? new URL(value).hostname : value.split(":")[0]!;
  if (value && typeof value === "object") {
    const o = value as http.RequestOptions;
    return String(o.hostname || o.host || "").split(":")[0]!;
  }
  return "";
};
/** Uzum uchun node:http, https va http2 umuman ishlatilmaydi, shuning uchun bu yo'llar to'liq yopiq. */
const refuse = (args: unknown[]) => {
  if (args.some((a) => isUzum(hostIn(a)))) throw new ReadOnlyViolation("fetch'dan boshqa yo'l");
};

export function installUzumGuard(): void {
  const g = globalThis as typeof globalThis & { [MARK]?: true };
  if (g[MARK]) return;
  g[MARK] = true;

  // Kimdir keyin fetch'ni almashtirsa (Next dev rejimida shunday qiladi), yangisi ham shu to'siq ichiga o'raladi.
  let current = guardFetch(globalThis.fetch);
  Object.defineProperty(globalThis, "fetch", { configurable: false, enumerable: true, get: () => current, set: (f: Fetch) => void (current = guardFetch(f)) });

  const closed = (mod: object, name: string) => {
    const real = (mod as Record<string, unknown>)[name] as (...a: unknown[]) => unknown;
    (mod as Record<string, unknown>)[name] = new Proxy(real, {
      apply: (f, self, args: unknown[]) => (refuse(args), Reflect.apply(f, self, args) as unknown),
      construct: (f, args: unknown[], target) => (refuse(args), Reflect.construct(f, args, target) as object),
    });
  };
  for (const mod of [http, https]) for (const name of ["request", "get"]) closed(mod, name);
  closed(http, "ClientRequest");
  closed(http2, "connect");
  syncBuiltinESMExports();
}

export { UZUM_ORIGIN };
