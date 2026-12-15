import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: false,
  images: {
    unoptimized: true,
  },
  outputFileTracingIncludes: {
    "/*": ["./data/**/*"],
    "/**": ["./data/**/*"],
  },
};

export default nextConfig;
