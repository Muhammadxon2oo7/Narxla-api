/** Bot profilini sozlaydi: nom, tavsif, rasm, buyruqlar, menyu, inline rejim. Hech kimga xabar yubormaydi: npm run bot-sozla */
import { Bot } from "grammy";
import { setupProfile } from "@/bot/profile";
import { appUrl } from "@/server/url";

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error("BOT_TOKEN berilmagan");
  process.exit(1);
}
const bot = new Bot(token);
await setupProfile(bot, appUrl(), process.argv.includes("--rasmsiz") ? null : "public/brend/avatar.jpg", console.log);
const me = await bot.api.getMe();
console.log(`@${me.username}: ${me.first_name}, inline ${me.supports_inline_queries ? "yoqilgan" : "o'chiq"}, guruhga qo'shish ${me.can_join_groups ? "ochiq" : "o'chiq"}`);
