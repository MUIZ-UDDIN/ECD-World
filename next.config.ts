import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "@prisma/client", "bcryptjs"],
  experimental: {
    // Static generation runs in worker processes; each opens its own Postgres
    // pool. One worker keeps the build inside Neon's connection budget.
    cpus: 1,
  },
};

export default nextConfig;
