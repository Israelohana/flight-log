import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // the flagship page lists the RIDY screenshots in public/ridy at request time
  outputFileTracingIncludes: { "/flagship": ["./public/ridy/**/*"] },
};
export default nextConfig;
