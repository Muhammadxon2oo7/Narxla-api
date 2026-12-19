import { extensionZip } from "@/server/extension";

export const GET = () =>
  new Response(new Uint8Array(extensionZip()), { headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="narxla-kengaytma.zip"', "Cache-Control": "no-store" } });
