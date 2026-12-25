import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const STATIC_ENTRIES = [
  'assets',
  'services',
  'about',
  'contact',
  'privacy-policy.html',
  'terms-and-conditions.html',
  '404.html',
  'robots.txt',
  'sitemap.xml',
];

export default defineConfig({
  plugins: [
    {
      name: 'copy-rayvexo-multipage-static',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) return;
        const distDir = path.resolve(__dirname, 'dist');
        fs.mkdirSync(distDir, {recursive: true});
        for (const entry of STATIC_ENTRIES) {
          const src = path.resolve(__dirname, entry);
          const dest = path.resolve(distDir, entry);
          if (fs.existsSync(src)) {
            fs.cpSync(src, dest, {recursive: true, force: true});
          }
        }
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'index.html'),
    },
  },
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
