import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Do'kon kalitini saqlash: AES-256-GCM, har yozuvga alohida nonce.
 * `context` (foydalanuvchi va do'kon raqami) shifrga bog'lanadi: yozuvni boshqa qatorga ko'chirib bo'lmaydi.
 *
 * SECRET_KEYS: "nom:base64[,nom:base64]". Birinchisi yangi yozuvlar uchun, qolganlari eskilarini o'qish uchun.
 */
type Ring = { name: string; key: Buffer }[];

export function parseKeys(text: string): Ring {
  const ring = text.split(",").map((part) => {
    const at = part.indexOf(":");
    const name = part.slice(0, at).trim();
    const key = Buffer.from(part.slice(at + 1).trim(), "base64");
    if (!/^[a-z0-9]{1,16}$/i.test(name) || key.length !== 32) throw new Error("SECRET_KEYS shakli noto'g'ri: nom:base64(32 bayt)");
    return { name, key };
  });
  if (new Set(ring.map((r) => r.name)).size !== ring.length) throw new Error("SECRET_KEYS: nom takrorlangan");
  return ring;
}

const LOCAL = "var/secret.keys";
let cached: Ring | null = null;
function ring(): Ring {
  if (cached) return cached;
  let text = process.env.SECRET_KEYS;
  if (!text) {
    if (process.env.REQUIRE_SECRETS === "1") throw new Error("SECRET_KEYS berilmagan");
    if (!existsSync(LOCAL)) {
      mkdirSync("var", { recursive: true, mode: 0o700 });
      writeFileSync(LOCAL, `a1:${randomBytes(32).toString("base64")}`, { mode: 0o600 });
    }
    text = readFileSync(LOCAL, "utf8");
  }
  return (cached = parseKeys(text));
}

/** Sir noto'g'ri bo'lsa, buni birinchi do'kon ulanganda emas, ishga tushishda bilamiz. */
export const checkSecrets = () => void ring();

export function seal(plain: string, context: string, keys: Ring = ring()): string {
  const { name, key } = keys[0]!;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [name, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function unseal(sealed: string, context: string, keys: Ring = ring()): string {
  const [name, iv, tag, body] = sealed.split(".");
  const found = keys.find((k) => k.name === name);
  if (!found || !iv || !tag || body === undefined) throw new Error("Shifrlangan yozuvni ochib bo'lmadi");
  const d = createDecipheriv("aes-256-gcm", found.key, Buffer.from(iv, "base64url"), { authTagLength: 16 });
  d.setAAD(Buffer.from(context)).setAuthTag(Buffer.from(tag, "base64url"));
  try {
    return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
  } catch {
    throw new Error("Shifrlangan yozuvni ochib bo'lmadi");
  }
}

/** Yozuv eski kalit bilan shifrlangan bo'lsa true: keyingi sinxronda yangisiga o'tkaziladi. */
export const needsRotation = (sealed: string, keys: Ring = ring()) => !sealed.startsWith(`${keys[0]!.name}.`);

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export interface TelegramUser {
  id: number;
  first_name?: string;
  language_code?: string;
}

/** Telegram Mini App yuborgan initData imzosini tekshiradi. Soxta yoki eskirgan bo'lsa null. */
export function verifyInitData(initData: string, botToken: string, now = Date.now(), maxAgeMs = 3_600_000): TelegramUser | null {
  if (!botToken || initData.length > 8_192) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") ?? "";
  if (!/^[0-9a-f]{64}$/.test(hash) || params.getAll("hash").length !== 1) return null;
  params.delete("hash");
  const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(check).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) return null;
  const issued = Number(params.get("auth_date")) * 1000;
  if (!Number.isFinite(issued) || now - issued > maxAgeMs || issued - now > 60_000) return null;
  try {
    const user = JSON.parse(params.get("user") ?? "") as TelegramUser;
    return Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch {
    return null;
  }
}

/** Vaqtdan hech narsa bilib bo'lmaydigan solishtirish. */
export const sameText = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
