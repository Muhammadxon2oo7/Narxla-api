import { breakdown } from "@/core/calc";
import { decodeShare } from "@/core/share";
import { pct, translator } from "@/i18n";
import { pickedCategory } from "@/server/picked";
import { openShare } from "@/server/quote";
import { searchCategories } from "@/tariffs/search";
import { splitProduct } from "./amount";
import { bold, codeOf, esc, quote, type Prefs } from "./flow";

/** Boshqa suhbatda @bot deb yozilganda chiqadigan natija. `code` bo'lsa, rasmli karta ham qo'shiladi. */
export interface Found {
  id: string;
  title: string;
  about: string;
  text: string;
  code: string | null;
}

function fromCode(code: string, u: Prefs): Found[] {
  const s = decodeShare(code);
  const q = s && openShare(s, u.lang);
  if (!s || !q) return [];
  const t = translator(u.lang);
  const { profit } = q.result;
  const line = `${t("card.price", { price: t.som(s.price) })}. ${t(profit < 0 ? "card.loss" : "card.left")}: ${t.som(Math.abs(profit))}`;
  return [{ id: "h", title: q.picked.name, about: line, code, text: `${bold(q.picked.name)}\n${esc(line)}\n${esc(t("inline.cost", { cost: t.som(s.form.cost) }))}\n\n<i>${esc(t("card.note"))}</i>` }];
}

export function inline(query: string, u: Prefs): Found[] {
  const text = query.trim().slice(0, 100);
  if (text.length < 2) return [];
  if (text.startsWith("h-")) return fromCode(text, u);
  const t = translator(u.lang);
  const { name, amount } = splitProduct(text);
  return searchCategories(name, 8).flatMap((c): Found[] => {
    const picked = pickedCategory(c, u.lang);
    if (!picked) return [];
    const q = amount && quote(u, c.id, amount.som);
    if (!q || !q.floor.ok) {
      const line = t("bot.cost", { name: picked.name, p: pct(picked.commission) });
      return [{ id: String(c.id), title: picked.name, about: t("inline.rate", { p: pct(picked.commission) }), text: `${esc(line)}\n${esc(picked.path)}`, code: null }];
    }
    const price = q.best?.price ?? q.floor.price;
    const left = t("bot.suggest", { price: t.som(price), profit: t.som(breakdown(q.inputs, price).profit) });
    return [{
      id: String(c.id),
      title: `${picked.name}. ${t("bot.atleast", { price: t.som(q.floor.price) })}`,
      about: t("inline.warn"),
      text: `${bold(picked.name)}\n${esc(t("bot.atleast", { price: t.som(q.floor.price) }))}. ${esc(left)}\n${esc(t("inline.cost", { cost: t.som(amount.som) }))}\n\n<i>${esc(t("card.note"))}</i>`,
      code: codeOf(u, c.id, amount.som, price),
    }];
  }).slice(0, 5);
}
