import { z } from "zod";

/** Faqat kerakli maydonlar o'qiladi. Xaridor ismi, telefoni va manzili tizimga umuman kirmaydi. */
const int = z.number().int();
const nullish = <T extends z.ZodType>(t: T) => t.nullish().transform((v) => v ?? null);

export const ShopsResponse = z.array(z.object({ id: int.positive(), name: z.string().nullish().transform((v) => v ?? "") }));

/** O'lchamlar millimetrda keladi. */
const Dimension = z.object({ length: nullish(z.number()), width: nullish(z.number()), height: nullish(z.number()) });
const Offer = z.object({ inOffer: nullish(z.boolean()), mechanicPrice: nullish(int), endDate: nullish(int), promoName: nullish(z.string()) });

const Sku = z.object({
  skuId: int.positive(),
  skuTitle: nullish(z.string()),
  skuFullTitle: nullish(z.string()),
  characteristics: nullish(z.string()),
  price: nullish(int.nonnegative()),
  purchasePrice: nullish(int.nonnegative()),
  commission: nullish(z.number()),
  dimensionalGroup: nullish(z.string()),
  returnedPercentage: nullish(z.number()),
  quantityActive: nullish(int),
  quantityFbs: nullish(int),
  quantitySold: nullish(int),
  quantityReturned: nullish(int),
  archived: nullish(z.boolean()),
  blocked: nullish(z.boolean()),
  skuDimension: nullish(Dimension),
  specialOffer: nullish(Offer),
});
const Product = z.object({
  productId: int.positive(),
  title: nullish(z.string()),
  category: nullish(z.string()),
  commission: nullish(z.number()),
  /** "4.8" yoki 4.8; baholanmagan tovarda bo'sh yoki "0.0". */
  rating: nullish(z.union([z.string(), z.number()])).catch(null),
  status: nullish(z.object({ value: nullish(z.string()) })),
  skuList: z.array(Sku).nullish().transform((v) => v ?? []),
});
export const ProductsResponse = z.object({
  productList: z.array(Product).nullish().transform((v) => v ?? []),
  totalProductsAmount: nullish(int),
});

const SoldSku = z.object({
  skuId: int.positive(),
  amount: nullish(int),
  amountReturns: nullish(int),
  sellPrice: nullish(int),
  commission: nullish(int),
  logisticDeliveryFee: nullish(int),
  purchasePrice: nullish(int),
});
/** `group=true` bo'lganda sotuvlar tovar ichida, SKU bo'yicha yig'ilgan holda keladi. */
const SoldProduct = z.object({ productId: int.positive(), items: z.array(SoldSku).nullish().transform((v) => v ?? []) });
export const SalesResponse = z.object({
  orderItems: z.array(SoldProduct).nullish().transform((v) => v ?? []),
  totalElements: nullish(int),
});

export type UzumShop = z.infer<typeof ShopsResponse>[number];
export type UzumProduct = z.infer<typeof Product>;
export type UzumSku = z.infer<typeof Sku>;
export type UzumSoldSku = z.infer<typeof SoldSku>;
