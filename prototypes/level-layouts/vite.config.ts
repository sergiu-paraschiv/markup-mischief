import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..').replaceAll('\\', '/');
const src = `${root}/src`;

/** Serves only this prototype. The game itself never loads anything from here. */
export default defineConfig({
  root: here,
  publicDir: `${root}/public`,
  cacheDir: `${root}/node_modules/.vite-level-layouts`,
  server: { port: 4311, strictPort: true, fs: { allow: [root] } },
  resolve: {
    alias: [
      { find: /^@(engine|game|gui)$/, replacement: `${src}/$1/index.ts` },
      { find: /^@(engine|game)\/(.+)$/, replacement: `${src}/$1/$2/index.ts` },
      { find: /^engine\/(.+)$/, replacement: `${src}/engine/$1` },
      { find: /^@src\/(.+)$/, replacement: `${src}/$1` },
      // The prototype must never reach the real backend
      {
        find: /^appwrite$/,
        replacement: `${root}/tests/helpers/fakeAppwrite.ts`,
      },
    ],
  },
  esbuild: {
    // Like the Angular CLI, see vitest.config.ts
    tsconfigRaw: {
      compilerOptions: {
        target: 'ES2020',
        useDefineForClassFields: false,
        experimentalDecorators: true,
      },
    },
  },
});
