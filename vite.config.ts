import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

// Security policy of the hosted page. AI Studio serves plain files, so the policy travels inside the page.
// Only the site's own scripts run, and the page cannot send data anywhere.
// The offline build replaces it with a stricter one that lists the exact script hashes.
const HOSTED_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig(() => {
  return {
    plugins: [
      // Text goes through src/i18n, which adds the Arabic dictionary to React's own JSX runtime
      react({jsxImportSource: '@i18n'}),
      tailwindcss(),
      {
        name: 'hosted-security-policy',
        // Not in the dev server, which needs inline scripts and a live connection
        apply: 'build',
        transformIndexHtml: () => [
          {tag: 'meta', attrs: {'http-equiv': 'Content-Security-Policy', content: HOSTED_CSP}, injectTo: 'head-prepend' as const},
        ],
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    // Fonts (about 75 KB) are inlined, so the tool looks the same on every computer
    build: {assetsInlineLimit: 120_000},
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@i18n': path.resolve(__dirname, 'src/i18n'),
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
