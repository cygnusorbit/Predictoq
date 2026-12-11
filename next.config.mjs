/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["mysql2"],
  turbopack: { root: import.meta.dirname },
  // Admin pages that moved under Settings (2026-12-11). The query string is kept.
  async redirects() {
    return ["users", "audit", "languages", "theme", "lottery-data"].map((page) => ({
      source: `/admin/${page}`,
      destination: `/admin/settings/${page}`,
      permanent: false,
    }));
  },
};

export default nextConfig;
