import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Production deploys (deploy/build.sh sets DEPLOY_BUILD=1):
  //  - ship .next/standalone: a server.js plus only the node_modules it needs,
  //    instead of the whole workspace. Tracing starts at the repo root so
  //    pnpm's packages are found.
  //  - skip type-checking and linting to deploy faster. Local `pnpm build` and
  //    the editor still report type errors.
  // Off for local builds; building standalone on Windows also needs symlink
  // permissions.
  ...(process.env.DEPLOY_BUILD === '1' && {
    output: 'standalone',
    outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
    typescript: { ignoreBuildErrors: true },
    eslint: { ignoreDuringBuilds: true },
    // Start tracing standalone's files as soon as the server bundle is
    // compiled, alongside the client compile, instead of after everything.
    experimental: { parallelServerBuildTraces: true },
    // Build/editor tools that Next's build-only files mention. The running
    // server never loads them, but tracing them (webpack + its toolchain,
    // the 9 MB typescript.js) was most of "Collecting build traces".
    outputFileTracingExcludes: {
      '*': [
        '**/node_modules/webpack/**',
        '**/node_modules/typescript/**',
        '**/node_modules/terser/**',
        '**/node_modules/uglify-js/**',
      ],
    },
  }),
  // Optional override so a preview build can sit beside a running one.
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

export default nextConfig;
