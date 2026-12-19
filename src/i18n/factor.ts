import type { Factor } from "@/core/factors";
import { num, times10, type Translator } from "./format";

/** Omil qiymati o'z birligida: narx so'mda, reyting o'ndan birda. */
export const factorValue = (t: Translator, id: Factor["id"], n: number) => (id === "price" ? t.som(n) : id === "rating" ? times10(n) : num(n));
/** "Narxi 94 000, ko'p sotilganlarida 45 000": bitta gapda ikkala son. */
export const factorLine = (t: Translator, f: Factor) => (f.id === "stock" ? t("fx.line.stock", { n: num(f.own) }) : t(`fx.line.${f.id}`, { a: factorValue(t, f.id, f.own), b: factorValue(t, f.id, f.top!) }));
