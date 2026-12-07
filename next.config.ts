import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // Foto profil dan foto atlet boleh sampai 2 MB; batas bawaan server action hanya 1 MB
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default nextConfig;
