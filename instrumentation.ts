/** Alohida turgan saytda baza ham, bot ham yo'q: ular serverda. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build" && !process.env.BACKEND_URL?.trim()) {
    const { boot } = await import("./src/boot");
    boot();
  }
}
