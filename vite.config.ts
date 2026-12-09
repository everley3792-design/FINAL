import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds one self-contained HTML (playable standalone, and copied into Android assets).
export default defineConfig({
  plugins: [preact(), viteSingleFile()],
  build: { target: 'es2020', assetsInlineLimit: 100_000_000, cssCodeSplit: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
