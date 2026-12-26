import { beforeAll, expect, it, vi } from 'vitest';
import { Element } from '@engine/core';
import { GameLevelScene } from '@game/scenes';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const LEVELS = [
  ['html', 1],
  ['html', 11],
  ['html', 21],
  ['html', 31],
  ['html', 50],
  ['css', 1],
  ['css', 11],
  ['css', 21],
  ['css', 31],
  ['css', 50],
] as const;
const ROUNDS = 3;
const FRAMES = 120;

interface Loop {
  workLoop: { workFn: (currentTime: number, deltaTime: number) => void };
}

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Adds the time spent in a loop's work to `times[name]`. */
function measure(owner: unknown, times: Record<string, number>, name: string) {
  const loop = (owner as Loop).workLoop;
  const work = loop.workFn;
  loop.workFn = (currentTime, deltaTime) => {
    const start = performance.now();
    work(currentTime, deltaTime);
    times[name] += performance.now() - start;
  };
}

/** Plays a level. Counting slows the game down, so it is not done while timing. */
function play(mode: 'html' | 'css', level: number, count = false) {
  seedRandom(7);
  const game = new Game();
  game.load(new GameLevelScene(mode, level), true);
  const times = { physics: 0, render: 0 };
  measure(game.physics, times, 'physics');
  measure(game.renderer, times, 'render');

  // Everything has landed by now, and the player walks from side to side.
  game.step(60);
  times.physics = times.render = 0;

  const visits = count && vi.spyOn(Element.prototype, 'children', 'get');
  const canvases = count && vi.spyOn(globalThis, 'OffscreenCanvas');
  for (let frame = 0; frame < FRAMES; frame += 30) {
    const key = frame % 60 === 0 ? 'ArrowRight' : 'ArrowLeft';
    game.press(key);
    game.step(30);
    game.release(key);
  }
  const counts = {
    visits: visits ? visits.mock.calls.length / FRAMES : 0,
    canvases: canvases ? canvases.mock.calls.length / FRAMES : 0,
  };
  if (visits) visits.mockRestore();
  if (canvases) canvases.mockRestore();
  game.root.remove();
  return {
    physics: times.physics / FRAMES,
    render: times.render / FRAMES,
    ...counts,
  };
}

beforeAll(loadGameAssets);

for (const [mode, level] of LEVELS) {
  it(`${mode} level ${level}`, () => {
    const { visits, canvases } = play(mode, level, true); // also warms up
    const rounds = Array.from({ length: ROUNDS }, () => play(mode, level));
    const result = {
      name: `${mode.toUpperCase()} ${level}`,
      physics: median(rounds.map(r => r.physics)),
      render: median(rounds.map(r => r.render)),
      visits,
      canvases,
    };
    expect(result.physics).toBeGreaterThan(0);
    console.log(`PERF ${JSON.stringify(result)}`);
  }, 300_000);
}
