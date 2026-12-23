import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // Food photos rarely change: let browsers keep them for a week instead of asking again on every visit.
  async headers() {
    return [{ source: "/food/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] }];
  },
};

export default config;
