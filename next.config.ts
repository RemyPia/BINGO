import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Page « Les jokers » retirée le 19 déc. : les jokers de chacun sont sur son profil (bouton SES JOKERS)
  async redirects() {
    return [{ source: "/les-jokers", destination: "/classement", permanent: false }];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
