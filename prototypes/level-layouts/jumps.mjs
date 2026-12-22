/** Jumps from every row to the next one, with the real physics: node jumps.mjs */
import { chromium } from 'playwright';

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
const browser = await chromium.launch({ channel: 'chrome' });
const waiting = [...IDS];
const lines = [];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      const page = await browser.newPage({
        viewport: { width: 800, height: 450 },
      });
      await page.goto(`http://localhost:4311/?id=${id}`);
      await page.waitForFunction(() => window.prototype?.ready);
      await page.waitForTimeout(700);
      const jumps = await page.evaluate(() => window.prototype.getJumps());
      const bad = [];
      let active = 0;
      for (const { field, from, to, x } of jumps) {
        if (field !== active) {
          await page.keyboard.press('Shift');
          active = field;
        }
        await page.evaluate(
          ([i, x, y]) => window.prototype.putPlayer(i, x, y),
          [field, x, from]
        );
        await page.waitForTimeout(350);
        const start = await page.evaluate(
          i => window.prototype.getFeet(i),
          field
        );
        await page.keyboard.down('ArrowUp');
        await page.waitForTimeout(60);
        await page.keyboard.up('ArrowUp');
        await page.waitForTimeout(850);
        const end = await page.evaluate(
          i => window.prototype.getFeet(i),
          field
        );
        if (Math.abs(start - from) > 3 || Math.abs(end - to) > 3) {
          bad.push(
            `field ${field}: from ${from} (stood at ${start}) to ${to}, landed at ${end}`
          );
        }
      }
      lines.push(
        `${id}: ${jumps.length} jumps, ${bad.length} failed ${bad.join('; ')}`
      );
      await page.close();
    }
  })
);
console.log(lines.sort().join('\n'));
await browser.close();
