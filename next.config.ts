import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  typescript: { ignoreBuildErrors: false },
  serverExternalPackages: ["grammy", "better-sqlite3"],
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};
export default config;
