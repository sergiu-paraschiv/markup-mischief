/** Takes pictures with and without the light: node pictures.mjs <folder> [level] */
import { chromium, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';

const [folder, level = '3'] = process.argv.slice(2);
const phone = {
  userAgent: devices['iPhone 12'].userAgent,
  hasTouch: true,
  deviceScaleFactor: 2,
};
const SCREENS = {
  computer: { viewport: { width: 1366, height: 768 } },
  upright: { viewport: { width: 390, height: 844 }, ...phone },
};
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all(
  Object.entries(SCREENS).flatMap(([screen, options]) =>
    ['off', 'force'].map(async light => {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', m => m.type() === 'error' && errors.push(m.text()));
      await page.goto(
        `http://localhost:4312/?level=${level}&seed=7&light=${light}`
      );
      await page
        .waitForFunction(() => window.trial?.ready, null, { timeout: 30_000 })
        .catch(() => errors.push('not ready'));
      await page.waitForTimeout(2500);
      await page.screenshot({
        path: `${folder}/${screen}-${light === 'off' ? 'without' : 'with'}.png`,
      });
      console.log(screen, light, errors.join(' | '));
      await context.close();
    })
  )
);
await browser.close();
