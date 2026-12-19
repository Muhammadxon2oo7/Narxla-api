import { breakdown } from "@/core/calc";
import { formInputs, type CalcForm } from "@/core/form";
import type { Shared } from "@/core/share";
import type { Lang } from "@/db/repo";
import { category, feePack } from "@/tariffs";
import type { PickedCategory } from "@/ui/category-picker";
import { pickedCategory } from "./picked";
import { popularCategories } from "./popular";

/** Sayt, bot va ulashish kartasi toifani bir xil nom va bir xil foiz bilan oladi. */
export function pick(cat: number, lang: Lang): PickedCategory | null {
  const c = category(cat);
  return popularCategories(lang).find((p) => p.id === cat) ?? (c ? pickedCategory(c, lang) : null);
}
export function openShare(s: Shared, lang: Lang) {
  const picked = pick(s.cat, lang);
  if (!picked) return null;
  const form: CalcForm = { ...s.form, commission: picked.commission, selfDelivery: picked.selfDelivery };
  const inputs = formInputs(form, feePack());
  return { picked, form, inputs, result: breakdown(inputs, s.price) };
}
