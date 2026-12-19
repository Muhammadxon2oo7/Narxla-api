import type { Product } from "@/db/repo";

/** [raqami, nomi, turi] */
export type Found = [number, string, string | null];
export interface Lookup { base: "/namuna" | "/dokon"; goods: Found[]; views: { name: string; path: string }[] }
export const foundOf = (list: Pick<Product, "id" | "title" | "variant">[]): Found[] => list.map((p) => [p.id, p.title, p.variant]);
