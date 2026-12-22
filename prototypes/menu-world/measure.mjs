/** Checks the controls and measures walks and speed. Needs the prototype's server. */
import { chromium } from 'playwright';

const URL = 'http://localhost:4310/?clean';
const PLACES = ['login', 'main', 'map', 'settings', 'profile'];

async function open(
  args = [],
  throttle = 1,
  viewport = { width: 1280, height: 720 }
) {
  const browser = await chromium.launch({ channel: 'chrome', args });
  const page = await browser.newPage({ viewport });
  page.on('pageerror', error => {
    console.error('The page failed:', error.message);
    process.exit(1);
  });
  await page.goto(URL);
  await page.waitForFunction(() => window.prototype, null, { timeout: 40_000 });
  const session = await page.context().newCDPSession(page);
  if (throttle > 1)
    await session.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  return { browser, page };
}

async function walks() {
  const { browser, page } = await open();
  const result = {};
  for (const from of PLACES) {
    for (const to of PLACES) {
      if (from === to) continue;
      result[`${from} > ${to}`] = await page.evaluate(
        ([from, to]) => {
          const { prototype } = window;
          prototype.goTo(from);
          prototype.finish();
          const limit = prototype.captain.longestWalk;
          prototype.captain.longestWalk = 1e9;
          const free = prototype.captain.walkTo(prototype.spot(to), 0);
          prototype.captain.jumpToEnd();
          prototype.goTo(from);
          prototype.finish();
          prototype.captain.longestWalk = limit;
          return Math.round(free);
        },
        [from, to]
      );
    }
  }
  await browser.close();
  return ['walks without the limit, ms', result];
}

async function controls() {
  const { browser, page } = await open();
  const checks = {};
  const place = () => page.evaluate(() => window.prototype.place);
  const focused = () =>
    page.evaluate(
      () =>
        document.activeElement?.getAttribute('aria-label') ??
        document.activeElement?.tagName
    );
  await page.evaluate(() => {
    window.prototype.goTo('main');
    window.prototype.finish();
  });
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  checks['arrows and Enter'] = await place();
  checks['is walking after it'] = await page.evaluate(
    () => window.prototype.isBusy
  );
  await page.keyboard.press('Escape');
  checks['Escape during the walk'] = await place();
  await page.waitForTimeout(100);
  await page.evaluate(() => window.prototype.goTo('map'));
  await page.waitForTimeout(150);
  checks['focus 150 ms after leaving for the map'] = await focused();
  await page.evaluate(() => window.prototype.goTo('profile'));
  await page.waitForTimeout(200);
  await page.evaluate(() => window.prototype.goTo('settings'));
  await page.waitForTimeout(300);
  await page.mouse.click(1240, 700);
  checks['changed twice, then a click on the scenery'] =
    `${await place()}, busy: ${await page.evaluate(() => window.prototype.isBusy)}`;
  checks['page scrolled away'] = await page.evaluate(
    () =>
      document.querySelector('#game').scrollLeft +
      document.querySelector('#game').scrollTop
  );
  await page.evaluate(() => {
    window.prototype.goTo('profile');
  });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Enter');
  checks['Enter twice from Profile'] = await place();
  await browser.close();
  return ['controls', checks];
}

/** From the main menu through some levels, only with the keyboard */
async function levels() {
  const { browser, page } = await open();
  const checks = {};
  const where = () =>
    page.evaluate(() => {
      const { level, place, player } = window.prototype;
      const at = level ? `level ${level.currentLevel.id}` : place;
      return `${at}, next is ${player.next.html}`;
    });
  const win = async () => {
    await page.waitForTimeout(300);
    await page.evaluate(() => window.prototype.win());
    await page.waitForTimeout(300);
  };
  const enter = async name => {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    checks[name] = await where();
  };
  await page.evaluate(() => {
    window.prototype.goTo('main');
    window.prototype.finish();
  });
  await page.waitForTimeout(200);
  await enter('Enter on the main menu');
  await win();
  await enter('Enter after a win');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  checks['Escape in a level'] = await page.evaluate(() =>
    window.prototype.level.paused ? 'paused' : 'not paused'
  );
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    window.prototype.player.next.html = 30;
    window.prototype.play('html', 30);
  });
  await win();
  await enter('Enter after level 30');
  await page.evaluate(() => window.prototype.play('html', 3));
  await win();
  await enter('Enter after winning level 3 again');
  await enter('Enter on the map');
  await page.evaluate(() => window.prototype.play('css', 50));
  await win();
  await enter('Enter after CSS level 50');
  await browser.close();
  return ['levels', checks];
}

/** Time the page needs for each frame, on a slowed down processor and without a GPU */
async function speed(name, throttle, prepare) {
  const { browser, page } = await open(['--disable-gpu'], throttle, {
    width: 1366,
    height: 650,
  });
  const result = await page.evaluate(async source => {
    const step = await (0, eval)(`(${source})`)(window.prototype);
    await new Promise(resolve => setTimeout(resolve, 1500));
    const times = [];
    let last = performance.now();
    const end = last + 4000;
    while (last < end) {
      step?.(last);
      const now = await new Promise(requestAnimationFrame);
      times.push(now - last);
      last = now;
    }
    times.sort((a, b) => a - b);
    const at = share =>
      Math.round(times[Math.floor(times.length * share)] * 10) / 10;
    return {
      'frames per second': Math.round(times.length / 4),
      'middle ms': at(0.5),
      'slowest 5% ms': at(0.95),
    };
  }, prepare.toString());
  await browser.close();
  return [`${name}, processor ${throttle}x slower`, result];
}
const still = async prototype => {
  prototype.goTo('map');
  prototype.finish();
};
const main = async prototype => {
  prototype.goTo('main');
  prototype.finish();
};
const walking = async prototype => {
  let next = 0;
  return now => {
    if (now < next) return;
    next = now + 1000;
    prototype.goTo(
      prototype.place === 'map'
        ? 'settings'
        : prototype.place === 'settings'
          ? 'main'
          : 'map'
    );
  };
};
const level = async prototype => {
  await prototype.play('html', 1);
};

/** How fast a character runs in a level */
async function runSpeed() {
  const { browser, page } = await open();
  await page.evaluate(
    async () => (window.level = await window.prototype.play('html', 1))
  );
  await page.waitForTimeout(900);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  const x = () =>
    page.evaluate(() => [
      window.level.activePlayer.position.x,
      performance.now(),
    ]);
  const [a, b] = [await x(), (await page.waitForTimeout(800), await x())];
  await browser.close();
  return [
    'running in a level, px/s',
    Math.round(((b[0] - a[0]) / (b[1] - a[1])) * 1000),
  ];
}

// node measure.mjs        everything, about a minute
// node measure.mjs quick  without the speed on slow processors
for (const [name, result] of await Promise.all([
  walks(),
  controls(),
  levels(),
  runSpeed(),
]))
  console.log(name, result);
if (process.argv[2] === 'quick') process.exit();
// One at a time, so that they don't slow each other down
for (const throttle of [1, 6]) {
  for (const [name, prepare] of [
    ['main menu, standing still', main],
    ['map, standing still', still],
    ['walking all the time', walking],
    ['HTML level 1', level],
  ]) {
    console.log(...(await speed(name, throttle, prepare)));
  }
}
