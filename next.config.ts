import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is the Next.js 16 default. Keep it on.
  cacheComponents: true,
  // Security headers. No CSP: a wrong policy would break the
  // player, fonts and Supabase calls; these headers are safe.
  // microphone=(self) is required for Voice recording, the
  // tuner and pitch practice.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
