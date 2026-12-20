import type { Product } from "@/db/repo";

export const searchTitle = (p: { title: string; variant: string | null }) => `${p.title}${p.variant ? ` ${p.variant}` : ""}`.trim().slice(0, 200);
/** Tovarning Uzumdagi sahifasi raqami. Qo'lda yozilganida faqat egasi havolasini bergan bo'lsa ma'lum. */
export const pageNumber = (p: Partial<Pick<Product, "marketplace" | "external_product" | "by_hand" | "page">>): number | null => (p.marketplace !== "uzum" ? null : p.by_hand ? (p.page ?? null) : (p.external_product ?? null));
/** Bitta tovarning turlari: bitta do'kondagi bitta raqam. Qo'lda yozilganlarning raqami do'kon ichida sanaladi. */
export const groupOf = (p: Pick<Product, "shop_id" | "external_product">) => `${p.shop_id}:${p.external_product}`;
/** "G102", "Buds 6", "Major V". */
export const numbered = (title: string) => /\d|(?<![\p{L}\d])[IVX]{1,4}(?![\p{L}\d])/u.test(title);
