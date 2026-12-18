import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "web-push"],
  poweredByHeader: false,
};

export default nextConfig;
