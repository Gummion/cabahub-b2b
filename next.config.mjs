/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverActions: { bodySizeLimit: '4mb' } },
  eslint: { ignoreDuringBuilds: true },
  outputFileTracingIncludes: { '/api/pdf/**': ['./public/pdf-logo.png'] },
};
export default nextConfig;
