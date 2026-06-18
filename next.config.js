/** @type {import('next').NextConfig} */
const path = require("path");

const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ['localhost'],
  },
  // No rewrites — all /api/* routes are handled by Next.js API route handlers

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
