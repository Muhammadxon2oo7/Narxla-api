/** Do'konlarning o'z rasm serverlari. Rasm ko'chirilmaydi, brauzer uni shu manzildan ochadi. Boshqa manzil saqlanmaydi ham, ochilmaydi ham. */
export const IMAGE_HOSTS = ["images.uzum.uz", "assets.asaxiy.uz", "olcha.uz", "cdn.mediapark.uz", "s3.fortifai.uz", "dl.bs365.uz", "asset.openshop.uz"];
export function shopImage(url: string | null): string | null {
  if (!url || url.length > 400 || !URL.canParse(url)) return null;
  const { protocol, hostname, port, href } = new URL(url);
  return protocol === "https:" && !port && IMAGE_HOSTS.includes(hostname) ? href : null;
}
