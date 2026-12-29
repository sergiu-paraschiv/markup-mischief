/** Measures what the light costs: node measure.mjs [html|css] [level]. Takes about a minute. */
import { chromium } from 'playwright';

const NO_CARD = ['--disable-gpu'];
/** The processor plays graphics card */
const PRETEND = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const CASES = [
  ['card, without light', [], 'off', 1],
  ['card, with light', [], 'on', 1],
  ['card, processor 6x slower, without light', [], 'off', 6],
  ['card, processor 6x slower, with light', [], 'on', 6],
  ['no card, without light', NO_CARD, 'off', 1],
  ['no card, asked for light', NO_CARD, 'on', 1],
  ['no card, light forced', PRETEND, 'force', 1],
];
const SECONDS = 5;
const [type = 'html', level = '9'] = process.argv.slice(2);

// One after the other, so that they don't slow each other down
for (const [name, args, light, throttle] of CASES) {
  const browser = await chromium.launch({ channel: 'chrome', args });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  await page.goto(
    `http://localhost:4312/?type=${type}&level=${level}&seed=7&light=${light}`
  );
  await page.waitForFunction(() => window.trial?.ready, null, {
    timeout: 30_000,
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  if (throttle > 1)
    await session.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.waitForTimeout(1500);
  const read = async () => {
    const { metrics } = await session.send('Performance.getMetrics');
    return metrics.find(({ name }) => name === 'TaskDuration').value;
  };
  const before = await read();
  const result = await page.evaluate(async seconds => {
    const { trial } = window;
    trial.times.length = 0;
    const frames = [];
    let last = performance.now();
    const end = last + seconds * 1000;
    while (last < end) {
      const now = await new Promise(requestAnimationFrame);
      frames.push(now - last);
      last = now;
    }
    const at = (list, share) =>
      list.length
        ? Number(
            [...list]
              .sort((a, b) => a - b)
              [Math.floor(list.length * share)].toFixed(2)
          )
        : undefined;
    return {
      count: frames.length,
      'slowest 5% of frames, ms': at(frames, 0.95),
      'light on the processor, ms': at(trial.times, 0.5),
      'has light': trial.light.place !== undefined && trial.light.strength > 0,
    };
  }, SECONDS);
  const { count, ...rest } = result;
  console.log(name, {
    'frames per second': Math.round(count / SECONDS),
    'page busy, ms per frame': Number(
      (((await read()) - before) * 1000) / count
    ).toFixed(2),
    ...rest,
  });
  await browser.close();
}
