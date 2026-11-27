import type { NextConfig } from "next";

const basePath = "/rice-farm-booking";

const nextConfig: NextConfig = {
  output: "export",
  devIndicators: false,
  basePath,
  assetPrefix: basePath,
  trailingSlash: true,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
};

export default nextConfig;
