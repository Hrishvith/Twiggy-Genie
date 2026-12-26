/**
 * Next.js settings. Every /api/* request is forwarded to the Twiggy API, so the browser talks
 * to one origin and the login cookie belongs to this site. Genie's own route is /genie.
 */
import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // Hide the Next.js dev-tools button: it covered the chat box in local runs. Dev only anyway.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
