import { NextResponse } from "next/server";
import { demoShop } from "@/demo";
import { api } from "@/server/api";
import { foundOf, type Lookup } from "@/server/lookup";
import { currentLang } from "@/server/web";

/** Tezkor qidiruv uchun tovarlar va saqlangan jadvallar. Namunada yurgan odamga namuna tovarlari. */
export async function GET(request: Request) {
  const demo = new URL(request.url).searchParams.get("n") === "1";
  const own = demo ? null : await api.lookup();
  const list: Lookup = own
    ? { base: "/dokon", goods: own.goods, views: own.views.map(({ name, path }) => ({ name, path })) }
    : { base: "/namuna", goods: foundOf(demoShop(await currentLang()).products), views: [] };
  return NextResponse.json(list, { headers: { "Cache-Control": "private, no-store" } });
}
