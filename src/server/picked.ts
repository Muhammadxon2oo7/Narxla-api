import type { Lang } from "@/db/repo";
import { inScript } from "@/i18n";
import type { Category } from "@/tariffs";
import { GROUPS } from "@/tariffs/groups";
import { POPULAR } from "@/tariffs/popular";

/** Ekranda tanlangan toifa. */
export interface PickedCategory {
  id: number | null;
  name: string;
  /** Uzum jadvalidagi nomi. */
  official: string;
  path: string;
  /** Uzum ombori orqali; yopiq bo'lsa o'zi yetkazish stavkasi. */
  commission: number;
  selfDelivery: boolean;
}

/** Toifani ekran shakliga keltiradi. Uzum omboriga olinmasa, o'zi yetkazish stavkasi ko'rsatiladi. */
export function pickedCategory(c: Category, lang: Lang, name?: string): PickedCategory | null {
  const { fbo, fbs, dbs } = c.rates;
  const commission = fbo ?? fbs ?? dbs;
  if (commission === null) return null;
  const official = c.path.at(-1)!;
  const path = c.path.slice(0, -1).slice(0, 2).map((g) => (lang === "ru" ? g : inScript(lang, GROUPS.get(g) ?? g))).join(", ");
  // Ko'p sotiladigan turlarning o'zbekcha nomi bor, qolganlari Uzum jadvalidagidek ruscha chiqadi.
  const uz = lang === "ru" ? undefined : POPULAR.find((p) => p.id === c.id)?.uz;
  return { id: c.id, name: name ?? (uz ? inScript(lang, uz) : official), official, path, commission, selfDelivery: fbo === null && fbs === null };
}
