import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import pkg from './package.json';

// Builds one self-contained HTML (playable standalone, and copied into Android assets).
export default defineConfig({
  plugins: [preact(), viteSingleFile()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2020', assetsInlineLimit: 100_000_000, cssCodeSplit: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
