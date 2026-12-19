import { InputFile, type Bot } from "grammy";
import { translator } from "@/i18n";

export const COMMANDS = ["hisob", "dokon", "tavsiya", "xabar", "til", "yordam", "ochir"] as const;

/** Bot profilini koddan sozlaydi. Alohida buyruq bilan ishlaydi: Telegram tez-tez o'zgartirishni cheklaydi. */
export async function setupProfile(bot: Bot, appUrl: string, photo: string | null, say: (line: string) => void = () => undefined) {
  const step = async (name: string, run: () => Promise<unknown>) => {
    try {
      await run();
      say(`tayyor: ${name}`);
    } catch (e) {
      say(`bo'lmadi: ${name} (${e instanceof Error ? e.message.slice(0, 200) : "xato"})`);
    }
  };
  for (const [lang, code] of [["uz", undefined], ["ru", "ru"]] as const) {
    const t = translator(lang);
    const more = code ? { language_code: code } : {};
    await step(`buyruqlar, ${lang}`, () => bot.api.setMyCommands(COMMANDS.map((c) => ({ command: c, description: t(`bot.cmd.${c}`) })), more));
    await step(`qisqa tavsif, ${lang}`, () => bot.api.setMyShortDescription(t("bot.about"), more));
    await step(`tavsif, ${lang}`, () => bot.api.setMyDescription(t("bot.about.long"), more));
  }
  await step("nom", async () => {
    if ((await bot.api.getMyName()).name !== "Narxla") await bot.api.setMyName("Narxla");
  });
  await step("inline rejim yoqildi, guruhga qo'shish o'chirildi", () =>
    bot.api.raw.setMySettings({ supports_inline_queries: true, inline_query_placeholder: translator("uz")("inline.hint"), can_join_groups: false }));
  if (photo) await step("profil rasmi", () => bot.api.raw.setMyProfilePhoto({ photo: { type: "static", photo: new InputFile(photo) } }));
  if (appUrl.startsWith("https:")) {
    await step("menyu tugmasi", () => bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: translator("uz")("bot.shop.open"), web_app: { url: `${appUrl}/tg` } } }));
  } else say("o'tkazildi: menyu tugmasi, APP_URL https emas");
}
