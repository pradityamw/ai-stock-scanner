/** @type {import('next').NextConfig} */
const path = require("path");

const GO_BACKEND_URL = process.env.GO_BACKEND_URL || "http://localhost:8080";

const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ['localhost'],
  },

  // Proxy /api/* requests to the Go backend.
  // Next.js auth routes (/api/auth/*) are kept local since they set
  // the session cookie — the Go backend handles /api/auth/* as well,
  // so we forward everything and let Go own auth too.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${GO_BACKEND_URL}/api/:path*`,
      },
    ];
  },

  webpack: (config, { isServer }) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      // Bypass yahoo-finance2's strict exports field by aliasing to the absolute file path.
      // This resolves the "Package path . is not exported" webpack error.
      'yahoo-finance2': path.resolve(__dirname, 'node_modules/yahoo-finance2/esm/src/index.js'),
      // Stub Deno-only test imports that yahoo-finance2 pulls in via createYahooFinance.js
      '@std/testing/mock': path.resolve(__dirname, 'lib/stubs/empty.js'),
      '@std/testing/bdd': path.resolve(__dirname, 'lib/stubs/empty.js'),
      '@gadicc/fetch-mock-cache/runtimes/deno.ts': path.resolve(__dirname, 'lib/stubs/empty.js'),
      '@gadicc/fetch-mock-cache/stores/fs.ts': path.resolve(__dirname, 'lib/stubs/empty.js'),
    };

    return config;
  },

  // Tell Next.js to transpile this ESM-only package
  transpilePackages: ['yahoo-finance2'],
};

module.exports = nextConfig;
