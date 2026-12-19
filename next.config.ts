import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  typescript: { ignoreBuildErrors: false },
  serverExternalPackages: ["grammy", "better-sqlite3"],
  // Rasm shriftlari yo'li dastur ishlaganda tuziladi: yig'ishda o'zi topilmaydi.
  outputFileTracingIncludes: { "/api/karta": ["./node_modules/@fontsource/onest/files/onest-*-600-normal.woff"] },
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};
export default config;
