import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Eigenständiger Server-Build für das Docker-Image (Coolify)
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  // Nur für `next dev`: Zugriff vom Handy im Heimnetz (z. B. http://192.168.178.65:3001) erlauben
  allowedDevOrigins: ["192.168.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
