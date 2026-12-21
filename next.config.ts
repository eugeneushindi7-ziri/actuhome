import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  compress: true,
  poweredByHeader: false,
  serverExternalPackages: ["node:sqlite"],
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  async redirects() {
    // Une seule adresse : www.actuhome.com renvoie vers actuhome.com (même session, mêmes liens).
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.actuhome.com" }],
        destination: "https://actuhome.com/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // Application Android : type reconnu par le téléphone, téléchargement direct, jamais de version périmée en cache.
        source: "/downloads/:file*.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: "attachment; filename=\"ActuHome.apk\"" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/:file(actuhome-.*\\.(?:png|svg)|favicon.*)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
};

export default nextConfig;
