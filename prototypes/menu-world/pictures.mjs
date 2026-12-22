/** Takes the pictures for docs/menu-ux. Needs the prototype's server, see README.md */
import { chromium, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { flow } from './flow.mjs';

const URL = 'http://localhost:4310/?clean';
const only = process.argv[2];
const out =
  process.argv[3] ??
  new globalThis.URL('../../docs/menu-ux', import.meta.url).pathname.replace(
    /^\/(\w:)/,
    '$1'
  );
await mkdir(out, { recursive: true });

const phone = {
  userAgent: devices['iPhone 12'].userAgent,
  hasTouch: true,
  deviceScaleFactor: 2,
};
const SCREENS = {
  computer: { viewport: { width: 1280, height: 720 } },
  sideways: { viewport: { width: 844, height: 390 }, ...phone },
  upright: { viewport: { width: 390, height: 844 }, ...phone },
};
const PLACES = ['login', 'main', 'map', 'settings', 'profile'];

const STATES = ['first', 'done', 'closed', 'offline', 'unsaved'];

const browser = await chromium.launch({ channel: 'chrome' });

async function open(screen, query = '', stopClock = false) {
  const page = await (await browser.newContext(screen)).newPage();
  const failed = new Promise((_, reject) => page.on('pageerror', reject));
  failed.catch(() => undefined);
  if (stopClock) await page.clock.install();
  await page.goto(`${URL}${query}`);
  await Promise.race([
    failed,
    page.waitForFunction(() => window.prototype, null, { timeout: 40_000 }),
  ]);
  if (stopClock) await page.clock.pauseAt(Date.now() + 1000);
  const shoot = async (name, prepare, argument) => {
    if (only && !name.includes(only)) return;
    await page.evaluate(prepare, argument);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(name);
  };
  return { page, shoot };
}

const show = ({ place, state = 'some', confirm }) => {
  const { prototype } = window;
  prototype.player.state = state;
  prototype.goTo(place);
  prototype.confirm = confirm;
  prototype.rebuild();
  prototype.finish();
};

const startLevel = ({ mode, level }) => {
  const { prototype } = window;
  prototype.player.next[mode] = level;
  prototype.play(mode, level);
};

/**
 * Four moments of one walk, next to each other. The clock of the page stands
 * still in between, so a busy computer can't change the picture.
 */
async function takeWalk() {
  if (only && !'walk'.includes(only)) return;
  const { page } = await open(SCREENS.computer, '&place=main', true);
  await page.clock.runFor(300);
  await page.evaluate(() => window.prototype.goTo('settings'));
  const images = [];
  let last = 0;
  for (const moment of [0, 250, 500, 950]) {
    if (moment > last) await page.clock.runFor(moment - last);
    last = moment;
    const image = await page.screenshot();
    images.push(
      `<figure><img src="data:image/png;base64,${image.toString('base64')}"><figcaption>${moment / 1000} s</figcaption></figure>`
    );
  }
  await takeDrawing(
    'walk',
    `<style>div{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:1300px;padding:12px;background:#fff;font:20px sans-serif}figure{margin:0}img{width:100%;display:block}figcaption{padding:4px 0}</style>${images.join('')}`
  );
}

async function takeDrawing(name, html) {
  if (only && !name.includes(only)) return;
  const page = await browser.newPage({
    viewport: { width: 1400, height: 1000 },
  });
  await page.setContent(
    `<body style="margin:0"><div style="float:left">${html}</div>`
  );
  await page.locator('div').screenshot({ path: `${out}/${name}.png` });
  console.log(name);
}

// The world is loaded once for every screen
await Promise.all([
  takeWalk(),
  takeDrawing('flow', flow),
  ...Object.entries(SCREENS).map(async ([screen, options]) => {
    const { shoot } = await open(options);
    for (const place of PLACES)
      await shoot(`${place}-${screen}`, show, { place });
    if (screen !== 'computer') return;
    for (const state of STATES)
      await shoot(`main-${state}`, show, { place: 'main', state });
    await shoot('map-done', show, { place: 'map', state: 'done' });
    await shoot('profile-confirm', show, { place: 'profile', confirm: 'html' });
  }),
  ...Object.entries(SCREENS).map(async ([screen, options]) => {
    if (only && !`level-${screen}win-${screen}win-tenth`.includes(only)) return;
    const { page, shoot } = await open(options);
    const win = async (name, mode, level) => {
      await page.evaluate(startLevel, { mode, level });
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.prototype.win());
      await page.waitForTimeout(1500);
      await shoot(name, () => undefined);
    };
    await page.evaluate(startLevel, { mode: 'html', level: 23 });
    await page.waitForTimeout(2500);
    await shoot(`level-${screen}`, () => undefined);
    await win(`win-${screen}`, 'html', 23);
    if (screen !== 'computer') return;
    await win('win-tenth', 'html', 30);
  }),
  open({ viewport: { width: 1760, height: 896 } }, '&world=1').then(
    ({ shoot }) => shoot('world', show, { place: 'main' })
  ),
]);
await browser.close();
