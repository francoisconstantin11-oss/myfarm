import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const backendUrl = (process.env.BACKEND_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  ...(isDev
    ? {
        async rewrites() {
          return [
            {
              source: "/api/:path*",
              destination: `${backendUrl}/api/:path*`,
            },
          ];
        },
      }
    : {
        output: "export",
        trailingSlash: true,
        images: {
          unoptimized: true,
        },
      }),
};

export default nextConfig;
