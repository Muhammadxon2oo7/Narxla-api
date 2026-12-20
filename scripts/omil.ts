/**
 * Narx qaysi belgi bilan birga yuradi: o'xshash tovarlar guruhi ichida o'lchanadi.
 * Har guruhda narx va belgi guruhning o'rtachasidan farqi bilan olinadi, keyin hamma guruh bo'yicha bitta og'ish chiqadi.
 * Oraliq guruhlarni 1 000 marta qayta tanlab topiladi. Nol oraliqqa tushsa yoki manfiy bo'lsa, belgi narxni ko'tarmaydi.
 * Ishlatish: MARKET_DB_PATH=baza.db npm run omil
 */
import { marketDb } from "../src/collect/store";
import { unlike } from "../src/collect/seek";
import { middle } from "../src/core/factors";

interface Row { product: number; title: string; category: string | null; price: number; orders: number | null; week: number | null; rating: number | null; reviews: number | null; photos: number | null; kinds: number }
const db = marketDb();
const rows = db.prepare(`SELECT * FROM (SELECT product, title, category, price, orders, week, rating, reviews, photos, count(*) OVER (PARTITION BY product) kinds, row_number() OVER (PARTITION BY product ORDER BY in_stock DESC, price) n
  FROM offers WHERE source = 'uzum' AND gone_at IS NULL AND product IS NOT NULL) WHERE n = 1`).all() as Row[];
const goods = new Map(rows.map((r) => [r.product, r]));
const groups = new Map<string, { title: string; ids: number[] }>();
const put = (key: string, title: string, id: number) => { const g = groups.get(key) ?? { title, ids: [] }; g.ids.push(id); groups.set(key, g); };
for (const { own, product } of db.prepare("SELECT own, product FROM peers WHERE near > 0").all() as { own: number; product: number }[]) if (goods.has(own)) put(`p${own}`, goods.get(own)!.title, product);
for (const { id, title, page } of db.prepare("SELECT s.id, s.title, p.page FROM seek_pages p JOIN seeks s ON s.id = p.seek WHERE p.near > 0 AND p.source = 'uzum'").all() as { id: number; title: string; page: string }[]) put(`s${id}`, title, Number(page.slice(page.lastIndexOf("-") + 1)));

const signs = {
  rating: (r: Row) => (r.rating !== null && (r.reviews ?? 0) >= 5 ? r.rating / 10 : null),
  orders: (r: Row) => Math.log1p(r.orders ?? 0), reviews: (r: Row) => Math.log1p(r.reviews ?? 0), week: (r: Row) => Math.log1p(r.week ?? 0),
  photos: (r: Row) => Math.min(r.photos ?? 0, 20), kinds: (r: Row) => Math.log(r.kinds),
};
type Sign = keyof typeof signs;
type Point = { x: number; y: number };
const seen = new Set<string>();
const sets: Record<Sign, Point[]>[] = [];
for (const { title, ids } of groups.values()) {
  const all = [...new Set(ids)].flatMap((id) => goods.get(id) ?? []).filter((r) => !unlike(title, r, false));
  const mid = middle(all.map((r) => r.price));
  const list = mid === null ? [] : all.filter((r) => r.price >= mid / 3 && r.price <= mid * 3);
  const key = list.map((r) => r.product).sort().join();
  if (list.length < 5 || seen.has(key)) continue;
  seen.add(key);
  sets.push(Object.fromEntries((Object.keys(signs) as Sign[]).map((k) => {
    const pts = list.flatMap((r) => { const x = signs[k](r); return x === null ? [] : [{ x, y: Math.log(r.price) }]; });
    const [mx, my] = [pts.reduce((s, p) => s + p.x, 0) / pts.length, pts.reduce((s, p) => s + p.y, 0) / pts.length];
    return [k, pts.map((p) => ({ x: p.x - mx, y: p.y - my }))];
  })) as Record<Sign, Point[]>);
}
let seed = 1;
const random = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
const slope = (list: Record<Sign, Point[]>[], k: Sign) => { let a = 0, b = 0; for (const s of list) for (const p of s[k]) { a += p.x * p.y; b += p.x * p.x; } return b === 0 ? 0 : a / b; };
console.log(`tovar ${goods.size}, guruh ${sets.length}`);
for (const k of Object.keys(signs) as Sign[]) {
  const again = Array.from({ length: 1_000 }, () => slope(sets.map(() => sets[Math.floor(random() * sets.length)]!), k)).sort((a, b) => a - b);
  console.log(k.padEnd(8), slope(sets, k).toFixed(3).padStart(7), `oraliq ${again[25]!.toFixed(3)} dan ${again[974]!.toFixed(3)} gacha, ${sets.reduce((s, g) => s + g[k].length, 0)} ta o'lchov`);
}
