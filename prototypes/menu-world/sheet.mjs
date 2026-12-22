/** Puts several pictures next to each other in one: node sheet.mjs <folder> <output> <height> <name>... */
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const [folder, output, height, ...names] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 2400, height: 900 } });
const images = await Promise.all(
  names.map(
    async name =>
      `<img style="height:${height}px" src="data:image/png;base64,${(await readFile(`${folder}/${name}.png`)).toString('base64')}">`
  )
);
await page.setContent(
  `<body style="margin:0"><div style="display:inline-flex;flex-wrap:wrap;gap:12px;max-width:2400px;padding:12px;background:#fff">${images.join('')}</div>`
);
await page.waitForFunction(() =>
  [...document.images].every(image => image.complete)
);
await page.locator('div').screenshot({ path: `${folder}/${output}.png` });
await browser.close();
