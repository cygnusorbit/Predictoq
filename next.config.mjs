/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["mysql2"],
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
