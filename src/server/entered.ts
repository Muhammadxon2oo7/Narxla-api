import { NextResponse } from "next/server";
import type { Entered } from "./back";
import { keepSession } from "./web";

/** Kirish natijasini brauzerga aytadi va cookie qo'yadi. Cookie faqat shu yerda, sayt tomonida yoziladi. */
export async function answer(job: Promise<Entered> | null, theme?: "light" | "dark"): Promise<Response> {
  let r: Entered;
  try {
    r = job ? await job : { state: "no" };
  } catch {
    return new NextResponse(null, { status: 503 });
  }
  if (r.state === "busy") return new NextResponse(null, { status: 429 });
  if (r.state === "other") return NextResponse.json({ from: r.from, to: r.to }, { status: 409 });
  if (r.state === "no") return NextResponse.json({ ok: false }, { status: 401 });
  await keepSession(r.session, r.lang, theme);
  return NextResponse.json({ ok: true });
}
