import type { Lang } from "@/db/repo";
import { inScript } from "@/i18n";
import { category } from "@/tariffs";
import { POPULAR } from "@/tariffs/popular";
import type { PickedCategory } from "@/ui/category-picker";
import { pickedCategory } from "./picked";

export const popularCategories = (lang: Lang): PickedCategory[] =>
  POPULAR.flatMap((p) => {
    const c = category(p.id);
    return (c && pickedCategory(c, lang, lang === "ru" ? p.ru : inScript(lang, p.uz))) ?? [];
  });
