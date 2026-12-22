/** Takes a picture of every layout: node pictures.mjs <folder> [wide|upright|sideways] [id...] */
import { chromium, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';

const [folder, screen = 'wide', ...only] = process.argv.slice(2);
const IDS = [
  'html-1',
  'html-2',
  'html-3',
  'html-4',
  'html-5',
  'css-1',
  'css-2',
  'css-3',
  'css-4',
  'css-5',
];
const phone = {
  userAgent: devices['iPhone 12'].userAgent,
  hasTouch: true,
  deviceScaleFactor: 2,
};
const SCREENS = {
  wide: { viewport: { width: 1366, height: 768 } },
  ultrawide: { viewport: { width: 1720, height: 720 } },
  sideways: { viewport: { width: 844, height: 390 }, ...phone },
  upright: { viewport: { width: 390, height: 844 }, ...phone },
};
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const waiting = only.length ? only : [...IDS];
const lines = [];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      const context = await browser.newContext(SCREENS[screen]);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(
        `http://localhost:4311/?id=${id}${process.env.TODAY ? '&today' : ''}`
      );
      await page
        .waitForFunction(() => window.prototype?.ready, null, {
          timeout: 30_000,
        })
        .catch(() => errors.push('not ready'));
      await page.waitForTimeout(1500);
      await page.screenshot({
        path: `${folder}/${id}-${process.env.TODAY ? 'today' : screen}.png`,
      });
      const info = await page
        .evaluate(() => ({
          zoom: window.prototype.zoom,
          problems: window.prototype.check(),
        }))
        .catch(() => ({}));
      lines.push(
        `${id} zoom ${info.zoom?.toFixed(2)} ${(info.problems ?? []).join('; ')} ${errors.join(' | ')}`
      );
      await context.close();
    }
  })
);
console.log(lines.sort().join('\n'));
await browser.close();
