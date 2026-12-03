import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      { source: '/Home', destination: '/', permanent: true },
      { source: '/Landingpage', destination: '/', permanent: true },
      { source: '/Login', destination: '/', permanent: true },
      // The sign-in page was removed; old links and bookmarks land on the main page.
      { source: '/signin', destination: '/', permanent: false },
    ];
  },
  // Production deploys (deploy/build.sh sets DEPLOY_BUILD=1 and builds with
  // `next build --turbopack`; local `pnpm build` still uses webpack):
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
    // Build/editor tools that Next's build-only files mention. The running
    // server never loads them, but tracing them (webpack + its toolchain,
    // the 9 MB typescript.js) was most of "Collecting build traces".
    outputFileTracingExcludes: {
      '*': [
        '**/node_modules/webpack/**',
        '**/node_modules/typescript/**',
        '**/node_modules/terser/**',
        '**/node_modules/uglify-js/**',
        // Build-time-only parts of Next that the production server never
        // loads here (no AMP, next/font, next/og, next/image, edge runtime or
        // middleware in this app). Big minified files: parsing them was most
        // of the remaining trace time, and sharp alone was ~20 MB of upload.
        '**/next/dist/compiled/amphtml-validator/**',
        '**/next/dist/compiled/@next/font/**',
        '**/next/dist/compiled/@vercel/og/**',
        '**/next/dist/compiled/@vercel/nft/**',
        '**/next/dist/compiled/postcss-preset-env/**',
        '**/next/dist/compiled/cssnano-simple/**',
        '**/next/dist/compiled/schema-utils3/**',
        '**/next/dist/compiled/@ampproject/**',
        // Next drops React's development builds from the output anyway;
        // excluding them here also stops them being parsed.
        '**/node_modules/react{,-dom}/**/*.development.js',
        '**/node_modules/postcss/**',
        '**/node_modules/caniuse-lite/**',
        '**/node_modules/source-map-js/**',
        '**/node_modules/sharp/**',
        '**/node_modules/@img/**',
      ],
    },
  }),
  // Optional override so a preview build can sit beside a running one.
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

export default nextConfig;
