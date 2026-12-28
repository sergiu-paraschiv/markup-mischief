import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';

const root = dirname(fileURLToPath(import.meta.url));
// tests/performance/compare.mjs also runs an older version of the source.
const src = (process.env['PERF_SRC'] ?? resolve(root, 'src')).replaceAll(
  sep,
  '/'
);
const goldensDir = resolve(root, 'tests/goldens');
const outputDir = resolve(root, 'tests/output');

function insideDir(dir: string, name: string) {
  const file = resolve(dir, `${name}.png`);
  if (!file.startsWith(dir + sep)) {
    throw new Error(`Refusing to touch a file outside ${dir}: ${name}`);
  }
  return file;
}

/** Tests run in the browser, so golden images are read and written here. */
const readGolden: BrowserCommand<[name: string]> = async (_ctx, name) => {
  try {
    return (await readFile(insideDir(goldensDir, name))).toString('base64');
  } catch {
    return null;
  }
};

const writeImage: BrowserCommand<
  [target: 'golden' | 'output', name: string, base64: string]
> = async (_ctx, target, name, base64) => {
  const file = insideDir(target === 'golden' ? goldensDir : outputDir, name);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(base64, 'base64'));
  return file;
};

export default defineConfig(({ mode }) => ({
  root,
  publicDir: resolve(root, 'public'),
  resolve: {
    // Mirrors "paths" and "baseUrl" in tsconfig.json
    alias: [
      {
        find: /^@(engine|game|gui|debugger|editor)$/,
        replacement: `${src}/$1/index.ts`,
      },
      {
        find: /^@(engine|game|editor)\/(.+)$/,
        replacement: `${src}/$1/$2/index.ts`,
      },
      { find: /^engine\/(.+)$/, replacement: `${src}/engine/$1` },
      { find: /^@src\/(.+)$/, replacement: `${src}/$1` },
      // Tests must never reach the real backend.
      {
        find: /^appwrite$/,
        replacement: `${root}/tests/helpers/fakeAppwrite.ts`,
      },
      { find: /^@tests\/(.+)$/, replacement: `${root}/tests/$1` },
    ],
  },
  optimizeDeps: {
    include: ['pako', 'binary-parser', 'rasterizehtml', '@angular/core'],
  },
  esbuild: {
    // The Angular CLI compiles with these, and class field semantics matter:
    // FixedSizeLayoutFlex would lose state with native class fields.
    tsconfigRaw: {
      compilerOptions: {
        target: 'ES2020',
        useDefineForClassFields: false,
        experimentalDecorators: true,
      },
    },
  },
  define: {
    // npm run test:bugs, npm run test:goldens and npm run test:old
    'import.meta.env.STRICT_BUGS': JSON.stringify(mode === 'bugs'),
    'import.meta.env.UPDATE_GOLDENS': JSON.stringify(mode === 'goldens'),
    'import.meta.env.OLD_BROWSER': JSON.stringify(mode === 'old'),
  },
  test: {
    include:
      mode === 'perf'
        ? ['tests/performance/*.perf.ts']
        : ['tests/**/*.spec.ts'],
    setupFiles: ['tests/setup.ts'],
    restoreMocks: true,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      viewport: { width: 1024, height: 768 },
      commands: { readGolden, writeImage },
      provider: playwright({
        launchOptions: {
          // Uses the Chrome already installed; TEST_BROWSER_CHANNEL=msedge works too.
          channel: process.env['TEST_BROWSER_CHANNEL'] ?? 'chrome',
          // Software canvas and a fixed colour profile: same pixels on any machine.
          // WebGL is drawn by the processor, and counts as slow.
          args: [
            '--disable-gpu',
            '--enable-unsafe-swiftshader',
            '--force-color-profile=srgb',
          ],
        },
        contextOptions: { deviceScaleFactor: 1 },
      }),
      instances: [{ browser: 'chromium' }],
    },
    coverage: {
      provider: 'istanbul',
      include: [
        'src/engine/**/*.ts',
        'src/game/**/*.ts',
        'src/gui/**/*.ts',
        'src/debugger/**/*.ts',
        'src/editor/*.ts',
      ],
      reporter: ['text', 'html', 'json-summary', 'json'],
      reportsDirectory: 'coverage',
      thresholds: {
        lines: 98,
        functions: 98,
        statements: 98,
        branches: 90,
        'src/engine/physics/**': { lines: 100, functions: 100 },
      },
    },
  },
}));
