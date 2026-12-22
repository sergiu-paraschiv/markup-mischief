/**
 * npm run test:perf [git ref]
 *
 * Plays the same levels with the source of a git ref (default: HEAD) and with
 * the working tree, and prints the time per frame of both.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ref = process.argv[2] ?? 'HEAD';
const baseline = resolve(root, 'tests/output/baseline');

rmSync(baseline, { recursive: true, force: true });
mkdirSync(baseline, { recursive: true });
const archive = execFileSync('git', ['archive', ref, 'src'], {
  cwd: root,
  maxBuffer: 1 << 30,
});
execFileSync('tar', ['-x', '-f', '-'], { cwd: baseline, input: archive });

function run(src) {
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [
      resolve(root, 'node_modules/vitest/vitest.mjs'),
      'run',
      '--mode',
      'perf',
      '--reporter=default',
    ],
    { cwd: root, encoding: 'utf8', env: { ...process.env, PERF_SRC: src } }
  );
  const results = [...stdout.matchAll(/PERF (\{.*\})/g)].map(m =>
    JSON.parse(m[1])
  );
  if (results.length === 0) {
    throw new Error(`No results for ${src}\n${stdout}\n${stderr}`);
  }
  return results;
}

const before = run(resolve(baseline, 'src'));
const after = run(resolve(root, 'src'));
rmSync(baseline, { recursive: true, force: true });

const cell = (a, b, digits) => `${a.toFixed(digits)} -> ${b.toFixed(digits)}`;
console.log(`Per frame, ${ref} -> working tree (a 60 FPS frame has 16.7 ms)`);
console.table(
  Object.fromEntries(
    before.map(a => {
      const b = after.find(r => r.name === a.name);
      return [
        a.name,
        {
          'physics ms': cell(a.physics, b.physics, 2),
          'drawing ms': cell(a.render, b.render, 2),
          'elements visited': cell(a.visits, b.visits, 0),
          'new canvases': cell(a.canvases, b.canvases, 1),
        },
      ];
    })
  )
);
