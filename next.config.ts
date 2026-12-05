import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  async rewrites() {
    if (process.env.PY_SERVICE_URL) {
      return [
        {
          source: "/api/py/:path*",
          destination: `${process.env.PY_SERVICE_URL}/api/py/:path*`,
        },
      ];
    }
    return [];
  },
};

export default nextConfig;
