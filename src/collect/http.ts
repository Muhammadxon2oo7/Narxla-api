import { readRobots, type Robots } from "./robots";

/**
 * Yig'uvchining tarmoqqa chiqadigan yagona eshigi. Faqat GET, faqat https, faqat reestrdagi manzillar.
 * Kalit va kirish belgisi yubormaydi, o'zini boshqa dastur deb ko'rsatmaydi. Cookie faqat `guest` saytda, sayt har mehmonga beradigani. Sayt to'sib qo'ysa, boshqa yo'l qidirmaydi: to'xtaydi.
 */
export type Stop =
  /** Sayt rad etdi: 401, 403, 429, 498 yoki odamligini tekshirish sahifasi. */
  | "blocked"
  /** robots.txt shu sahifani yopgan. */
  | "robots"
  /** Sayt ochilmadi yoki 5xx qaytardi. */
  | "down"
  /** Sahifa bor, lekin kutilgan shaklda emas. */
  | "shape"
  /** Kunlik chegara tugadi. */
  | "budget"
  | "gone";
export class Halt extends Error {
  constructor(readonly why: Stop, readonly detail = "") {
    super(`${why}${detail && `: ${detail}`}`);
    this.name = "Halt";
  }
}

export type Transport = (url: string, init: RequestInit) => Promise<Response>;
const network: Transport = (url, init) => fetch(url, init);

export interface Reply {
  /** null: oxirgi marta o'qilganidan beri o'zgarmagan (304). */
  text: string | null;
  tag: string | null;
  changed: string | null;
  ms: number;
  bytes: number;
  /** Yo'naltirishlardan keyingi manzil. */
  at: string;
}
export interface Site {
  /** Ruxsat etilgan manzillar: boshqasiga so'rov chiqmaydi, yo'naltirilsa ham. */
  hosts: readonly string[];
  /** So'rovlar orasidagi eng qisqa oraliq, ms. */
  gap: number;
  /** Bir ishga tushishda eng ko'pi bilan nechta so'rov. */
  budget: number;
  /** Sayt sahifani ko'rsatishdan oldin har mehmonga cookie beradi. U faqat shu ishga tushishda, xotirada turadi. */
  guest?: true;
}

/** Odamligini tekshirish sahifasi 200 bilan ham kelishi mumkin. */
const WALL = /<title>[^<]*(?:just a moment|attention required|are you (?:a )?human|captcha|access denied|проверка браузера|вы не робот)/i;
const LIMIT = 14_000_000;
const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Reader {
  private robots: Robots | null = null;
  private last = 0;
  private readonly jar = new Map<string, string>();
  used = 0;
  constructor(
    private readonly site: Site,
    private readonly agent: string,
    private readonly transport: Transport = network,
    private readonly wait: (ms: number) => Promise<void> = nap,
  ) {}

  private async send(url: URL, headers: Record<string, string>): Promise<Response> {
    if (url.protocol !== "https:" || url.port || url.username || !this.site.hosts.includes(url.hostname)) throw new Halt("robots", "begona manzil");
    if (this.used >= this.site.budget) throw new Halt("budget");
    const gap = Math.max(this.site.gap, (this.robots?.delay ?? 0) * 1_000);
    const left = this.last + gap - Date.now();
    if (left > 0) await this.wait(left);
    this.used++;
    this.last = Date.now();
    const cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    let r: Response;
    try {
      r = await this.transport(url.href, { method: "GET", headers: { "User-Agent": this.agent, "Accept-Language": "uz,ru;q=0.8", ...(cookie && { Cookie: cookie }), ...headers }, redirect: "manual", credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(45_000) });
    } catch {
      throw new Halt("down");
    }
    if (this.site.guest) for (const line of r.headers.getSetCookie()) {
      const [, name, value] = /^\s*([^=;\s]+)=([^;]*)/.exec(line) ?? [];
      if (name && this.jar.size < 20 && value!.length < 8_000) this.jar.set(name, value!);
    }
    return r;
  }

  /** robots.txt o'qilmasa, hamma narsa yopiq deb olinadi: 404 bundan mustasno, u "qoida yo'q" degani. */
  private async rules(host: string): Promise<Robots> {
    if (this.robots) return this.robots;
    const r = await this.send(new URL(`https://${host}/robots.txt`), {});
    const moved = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    const got = moved && URL.canParse(moved, `https://${host}`) ? await this.send(new URL(moved, `https://${host}`), {}) : r;
    if (got.status === 404) return (this.robots = readRobots("", this.agent));
    if (got.status >= 500) throw new Halt("down", "robots");
    if (!got.ok) throw new Halt("blocked", "robots");
    return (this.robots = readRobots(await got.text(), this.agent));
  }
  async about(host = this.site.hosts[0]!): Promise<Robots> {
    return this.rules(host);
  }

  async get(address: string, known: { tag?: string | null; changed?: string | null } = {}): Promise<Reply> {
    let url = new URL(address);
    const robots = await this.rules(this.site.hosts[0]!);
    const started = Date.now();
    for (let hop = 0; hop < (this.site.guest ? 5 : 3); hop++) {
      if (!robots.allowed(url.pathname + url.search)) throw new Halt("robots", url.pathname);
      const r = await this.send(url, { Accept: "text/html,application/xml;q=0.9,application/json;q=0.9,*/*;q=0.5", ...(known.tag && { "If-None-Match": known.tag }), ...(known.changed && { "If-Modified-Since": known.changed }) });
      if (r.status === 304) return { text: null, tag: known.tag ?? null, changed: known.changed ?? null, ms: Date.now() - started, bytes: 0, at: url.href };
      if (r.status >= 300 && r.status < 400) {
        const to = r.headers.get("location");
        if (!to || !URL.canParse(to, url)) throw new Halt("gone");
        url = new URL(to, url);
        continue;
      }
      if ([401, 402, 403, 407, 429, 451, 498].includes(r.status)) throw new Halt("blocked", String(r.status));
      if (r.status === 404 || r.status === 410) throw new Halt("gone");
      if (!r.ok) throw new Halt("down", String(r.status));
      const raw = Buffer.from(await r.arrayBuffer());
      if (raw.byteLength > LIMIT) throw new Halt("shape", "juda katta");
      const text = raw.toString("utf8");
      if (WALL.test(text.slice(0, 4_000))) throw new Halt("blocked", "tekshiruv sahifasi");
      return { text, tag: r.headers.get("etag"), changed: r.headers.get("last-modified"), ms: Date.now() - started, bytes: raw.byteLength, at: url.href };
    }
    throw new Halt("gone");
  }
}
