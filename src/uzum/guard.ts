import { syncBuiltinESMExports } from "node:module";
import http from "node:http";
import https from "node:https";
import { assertReadOnly, ReadOnlyViolation, UZUM_ORIGIN } from "./routes";

/**
 * Ikkinchi, mustaqil to'siq: butun jarayon bo'yicha.
 *
 * Mijoz qatlamini kimdir chetlab o'tib, to'g'ridan-to'g'ri `fetch` yoki `node:https` chaqirsa ham,
 * Uzum domeniga o'qishdan boshqa so'rov chiqmaydi.
 */
const HOST = /(^|\.)uzum\.(uz|com)$/i;
const MARK = Symbol.for("qoladi.uzum.guard");

const isUzum = (host: string) => HOST.test(host.replace(/\.$/, ""));

export function installUzumGuard(): void {
  const g = globalThis as typeof globalThis & { [MARK]?: true };
  if (g[MARK]) return;
  g[MARK] = true;

  const realFetch = globalThis.fetch;
  globalThis.fetch = function guardedFetch(input: RequestInfo | URL, init?: RequestInit) {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input));
    if (isUzum(url.hostname)) {
      const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
      const hasBody = (init?.body ?? request?.body ?? null) !== null;
      try {
        assertReadOnly(method, url, hasBody);
      } catch (e) {
        return Promise.reject(e);
      }
      // Boshqa manzilga yo'naltirish kalitni begona serverga olib ketishi mumkin.
      return realFetch(input, { ...init, redirect: "error" });
    }
    return realFetch(input, init);
  } as typeof fetch;

  // Uzum uchun node:http(s) umuman ishlatilmaydi, shuning uchun bu yo'l to'liq yopiq.
  for (const mod of [http, https]) {
    for (const name of ["request", "get"] as const) {
      const real = mod[name] as (...a: unknown[]) => http.ClientRequest;
      (mod as unknown as Record<string, unknown>)[name] = function guarded(...args: unknown[]) {
        const [first, second] = args;
        const options = (typeof first === "object" && !(first instanceof URL) ? first : second) as http.RequestOptions | undefined;
        const fromUrl = typeof first === "string" || first instanceof URL ? new URL(String(first)).hostname : "";
        const host = options?.hostname ?? options?.host ?? fromUrl;
        if (isUzum(String(host).split(":")[0]!) || isUzum(fromUrl)) throw new ReadOnlyViolation("node:http orqali chaqiruv");
        return real.apply(mod, args);
      };
    }
  }
  syncBuiltinESMExports();
}

export { UZUM_ORIGIN };
