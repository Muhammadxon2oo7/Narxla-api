import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LANGS, messages, type MessageKey } from "@/i18n";
import { appUrl } from "./url";
import { zip } from "./zip";

const FILES = ["manifest.json", "oqish.js", "sahifa.js", "dokon.js", "fon.js", "oyna.html", "oyna.css", "oyna.js"] as const;

/** Kengaytma fayllari shu serverning manzili va matnlari bilan. */
export function extensionFiles(): { name: string; data: Buffer }[] {
  const keys = (Object.keys(messages("uz")) as MessageKey[]).filter((k) => k.startsWith("ext.") || k === "som");
  const texts = Object.fromEntries(LANGS.map((l) => [l.code, Object.fromEntries(keys.map((k) => [k, messages(l.code)[k]]))]));
  const root = process.cwd();
  return [
    ...FILES.map((name) => ({ name, data: Buffer.from(readFileSync(join(root, "kengaytma", name), "utf8").replaceAll("__APP__", appUrl())) })),
    { name: "matn.js", data: Buffer.from(`const MATN = ${JSON.stringify(texts)};\n`) },
    { name: "belgi.png", data: readFileSync(join(root, "app", "apple-icon.png")) },
  ];
}
export const extensionZip = () => zip(extensionFiles().map((f) => ({ ...f, name: `narxla-kengaytma/${f.name}` })));
