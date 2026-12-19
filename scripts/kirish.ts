/** Telegram'siz, o'z kompyuterida ishlatish uchun kirish havolasi: npm run kirish */
import { db } from "@/db";
import { createLocalUser } from "@/db/repo";
import { createLoginLink } from "@/server/session";
import { appUrl } from "@/server/url";

const row = db().prepare("SELECT id FROM users WHERE telegram_id IS NULL ORDER BY id LIMIT 1").get() as { id: number } | undefined;
console.log(`${appUrl()}/kirish#${createLoginLink(db(), row?.id ?? createLocalUser(db()))}`);
console.log("5 daqiqa, bir marta ishlaydi.");
