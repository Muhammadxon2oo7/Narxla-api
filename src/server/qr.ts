import qrcode from "qrcode-generator";

/** Havolaning QR ko'rinishi: SVG yo'li va tomoni nechta katak. Rasm emas, shuning uchun mavzu rangini oladi. */
export function qrOf(text: string): { path: string; size: number } {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let path = "";
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return { path, size };
}
