import { NextResponse } from "next/server";
import { isModule } from "@/analysis";
import { arrange, impactText, lookFrom, raw } from "@/analysis/arrange";
import { METRICS } from "@/analysis/metrics";
import { dayName, momentName, translator } from "@/i18n";
import { analysis, given } from "@/server/analysis-page";
import { sheet } from "@/server/csv";
import { currentLang } from "@/server/web";
import { xlsx } from "@/server/xlsx-write";
import { sourceLabel } from "@/sources/registry";

/** Ekrandagi jadvalning o'zi, o'sha saralash va qidiruv bilan. Ikkinchi varaqda manbasi, vaqti va taxminlari. */
export async function GET(request: Request) {
  const v = given(Object.fromEntries(new URL(request.url).searchParams));
  if (!isModule(v.m)) return new NextResponse(null, { status: 404 });
  const lang = await currentLang();
  const t = translator(lang);
  const { real, result: r } = await analysis(lang, v.m, v);
  const head = [t("g.title"), t("an.x.note"), ...r.columns.map((c) => `${t(`me.${c}`)}${METRICS[c] === "bp" ? ", %" : METRICS[c] === "som" ? t("an.x.som") : ""}`)];
  const rows = [head, ...arrange(r.rows, lookFrom(v)).map((x) => [x.title, x.note, ...r.columns.map((c) => raw(t, c, x.cells[c]))])];
  const about: (string | null)[][] = [
    [t("an.x.about"), t(`an.q.${r.id}`)],
    ...(real ? [] : [[t("shop.demo.name"), t("an.x.demo")]]),
    [t("an.x.answer"), r.headline],
    ...(r.impact ? [[t("an.c.impact"), `${impactText(t, r.impact)}, ${t(`an.kind.${r.impact.kind}`)}`]] : []),
    [t("an.x.how"), t(`an.how.${r.id}`)],
    [t("an.c.sure"), t(`an.sure.${r.confidence}`)],
    [t("an.x.asof"), r.asOf === null ? null : r.asOf.length > 10 ? momentName(lang, r.asOf) : dayName(lang, r.asOf, true)],
    [t("an.x.sources"), r.sources.map((s) => sourceLabel(t, s)).join(", ")],
    ...r.assumptions.map((a, i) => [i === 0 ? t("an.x.assume") : null, a]),
    [t("an.x.made"), momentName(lang, new Date().toISOString())],
  ];
  const name = `narxla-${r.id}-${new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10)}`;
  const csv = v.fayl === "csv";
  return new NextResponse(csv ? sheet(rows) : new Uint8Array(xlsx([{ name: t("an.x.table"), rows }, { name: t("an.x.about"), rows: about }])), {
    headers: {
      "Content-Type": csv ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.${csv ? "csv" : "xlsx"}"`, "Cache-Control": "no-store",
    },
  });
}
