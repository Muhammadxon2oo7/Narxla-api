/** robots.txt qoidalari (RFC 9309): eng uzun mos qoida yutadi, teng bo'lsa ruxsat yutadi. */
export interface Robots {
  allowed: (path: string) => boolean;
  /** Sayt so'ragan oraliq, soniyada. */
  delay: number | null;
  sitemaps: string[];
}

interface Rule { allow: boolean; size: number; test: RegExp }
const pattern = (path: string) => {
  // So'raladigan manzil kodlangan bo'ladi, qoidadagi kirill harflari ham shu ko'rinishga keladi.
  path = path.replace(/[^\x00-\x7F]+/g, encodeURIComponent);
  const end = path.endsWith("$");
  const body = (end ? path.slice(0, -1) : path).split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${body}${end ? "$" : ""}`);
};

export function readRobots(text: string, agent: string): Robots {
  const groups: { agents: string[]; rules: Rule[]; delay: number | null }[] = [];
  const sitemaps: string[] = [];
  let open = false;
  for (const raw of text.split(/\r?\n/)) {
    const [, key, value] = /^\s*([a-z-]+)\s*:\s*(.*)$/i.exec(raw.replace(/#.*/, "")) ?? [];
    if (!key) continue;
    const k = key.toLowerCase();
    const v = value!.trim();
    if (k === "sitemap") { sitemaps.push(v); continue; }
    if (k === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [], delay: null });
      open = true;
      if (v) groups.at(-1)!.agents.push(v.toLowerCase());
      continue;
    }
    const group = groups.at(-1);
    if (!group) continue;
    open = false;
    if (k === "crawl-delay" && Number(v) > 0) group.delay = Number(v);
    // Bo'sh "Disallow:" hech narsani yopmaydi.
    if ((k === "allow" || k === "disallow") && v) group.rules.push({ allow: k === "allow", size: v.length, test: pattern(v.startsWith("/") || v.startsWith("*") ? v : `/${v}`) });
  }
  const name = agent.toLowerCase().split("/")[0]!;
  const named = groups.filter((g) => g.agents.some((a) => a !== "*" && name.includes(a)));
  const mine = named.length > 0 ? named : groups.filter((g) => g.agents.includes("*"));
  const rules = mine.flatMap((g) => g.rules);
  return {
    sitemaps,
    delay: mine.reduce<number | null>((m, g) => (g.delay === null ? m : Math.max(m ?? 0, g.delay)), null),
    allowed: (path) => {
      let best: Rule | null = null;
      for (const r of rules) if (r.test.test(path) && (!best || r.size > best.size || (r.size === best.size && r.allow))) best = r;
      return best?.allow ?? true;
    },
  };
}
