/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@thesis-desk/client"],
  webpack: (config) => {
    // packages/client uses NodeNext-style ".js" specifiers for its .ts sources.
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    config.resolve.fallback = { ...config.resolve.fallback, fs: false, os: false, path: false, crypto: false };
    return config;
  },
};
export default nextConfig;
