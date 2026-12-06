import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // no Next.js badge in the corner during development
  cacheComponents: true,
  partialPrefetching: true,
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
