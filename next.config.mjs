/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["mysql2"],
  turbopack: { root: import.meta.dirname },
  // Admin > Media uploads pictures through a server action; the default limit is 1 MB. The media size setting stays below this.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // Admin pages that moved under Settings (2026-12-11). The query string is kept.
  async redirects() {
    const moved = ["users", "audit", "languages", "theme", "lottery-data", "ticker", "pages", "posts", "sections", "media", "menus"];
    return moved.flatMap((page) => [
      { source: `/admin/${page}`, destination: `/admin/settings/${page}`, permanent: false },
      { source: `/admin/${page}/:path*`, destination: `/admin/settings/${page}/:path*`, permanent: false },
    ]);
  },
};

export default nextConfig;
