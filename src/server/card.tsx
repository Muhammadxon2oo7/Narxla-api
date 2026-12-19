import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { CORNER, PIECE } from "@/brand/shape";
import { hex, LIGHT } from "@/brand/tokens";
import { COST_KEYS } from "@/core/calc";
import type { Shared } from "@/core/share";
import type { Lang } from "@/db/repo";
import { translator } from "@/i18n";
import { openShare } from "./quote";

const SUBSETS = ["latin", "latin-ext", "cyrillic", "cyrillic-ext"];
let fonts: Promise<{ name: string; data: Buffer; weight: 600; style: "normal" }[]> | null = null;
const loadFonts = () =>
  (fonts ??= Promise.all(
    SUBSETS.map(async (s) => ({ name: `Onest ${s}`, weight: 600 as const, style: "normal" as const, data: await readFile(join(process.cwd(), `node_modules/@fontsource/onest/files/onest-${s}-600-normal.woff`)) })),
  ));
const FAMILY = SUBSETS.map((s) => `"Onest ${s}"`).join(", ");
const C = { ink: hex(LIGHT.ink), soft: hex(LIGHT["ink-2"]), rest: hex(LIGHT.rest), paper: hex(LIGHT.paper), bad: hex(LIGHT.bad), badTint: hex(LIGHT["bad-tint"]) };
/** Chizuvchi yordamchi shriftda yo'q bo'shliqni kvadrat qilib qo'yadi, shuning uchun oddiysiga almashtiramiz. */
const plain = (s: string) => s.replace(/[\u00A0\u202F]/g, " ");

const Mark = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32"><path d={CORNER} fill={C.ink} /><rect x={PIECE.x} y={PIECE.y} width={PIECE.size} height={PIECE.size} rx={PIECE.r} fill={C.rest} /></svg>
);

/** Ulashish rasmi, 1200 x 630. `shared` bo'lmasa, umumiy brend rasmi. */
export async function card(lang: Lang, shared: Shared | null): Promise<Response> {
  const t = translator(lang);
  const q = shared && openShare(shared, lang);
  const b = q?.result;
  const loss = b ? b.profit < 0 : false;
  const share = b ? Math.sqrt(Math.max(0, Math.min(1, b.margin / 10_000))) : 0.45;
  const parts = b ? COST_KEYS.map((k) => Math.max(0, b.parts[k])).filter((v) => v > 0) : [34, 22, 9, 6];
  const whole = b ? Math.max(b.price, parts.reduce((x, y) => x + y, 0)) : 100;
  const tape = (v: number) => Math.max(6, Math.round((v / whole) * 1_020));
  const shade = ["#2b2e35", "#474b54", "#636872", "#7f848f", "#9aa0aa", "#b4b9c2", "#c8ccd3", "#d6d9de"];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 72px 56px", background: C.paper, color: C.ink, fontFamily: FAMILY, fontWeight: 600 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 44, letterSpacing: -1.6 }}><Mark size={56} />Narxla</div>
          {q && <div style={{ display: "flex", fontSize: 30, color: C.soft }}>{plain(q.picked.name).slice(0, 42)}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          {b ? (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 34, color: C.soft }}>{t(loss ? "card.loss" : "card.left")}</div>
              <div style={{ display: "flex", fontSize: 124, letterSpacing: -6, lineHeight: 1.1, color: loss ? C.bad : C.ink }}>{plain(t.som(Math.abs(b.profit)))}</div>
              <div style={{ display: "flex", fontSize: 34 }}>{plain(t("card.price", { price: t.som(b.price) }))}</div>
            </div>
          ) : (
            <div style={{ display: "flex", width: 760, fontSize: 84, letterSpacing: -3.6, lineHeight: 1.06 }}>{plain(t("calc.title"))}</div>
          )}
          <div style={{ display: "flex", position: "relative", width: 190, height: 190, borderRadius: 22, background: loss ? C.bad : C.ink }}>
            {!loss && <div style={{ display: "flex", position: "absolute", right: 0, bottom: 0, width: 190 * share + 12, height: 190 * share + 12, background: C.paper, borderTopLeftRadius: 26, borderBottomRightRadius: 22 }} />}
            {!loss && <div style={{ display: "flex", position: "absolute", right: 0, bottom: 0, width: 190 * share, height: 190 * share, background: C.rest, borderRadius: 22 }} />}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", gap: 6, height: 54 }}>
            {parts.map((v, i) => <div key={i} style={{ display: "flex", width: tape(v), background: shade[i % shade.length], borderRadius: 6 }} />)}
            {!loss && <div style={{ display: "flex", flexGrow: 1, background: C.rest, borderRadius: 6 }} />}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: C.soft }}>{plain(t(b ? "card.note" : "calc.lead"))}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts(), headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
