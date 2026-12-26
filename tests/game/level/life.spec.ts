import { beforeEach, describe, expect, it } from 'vitest';
import { Scene, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import {
  createBeach,
  createCave,
  createChamber,
  createDeck,
  createGunDeck,
  createHold,
  createJetty,
  createLookout,
  createSandbanks,
  createTemple,
  type LevelPlace,
} from '@src/game/scenes/level/places';
import {
  createDrip,
  createDust,
  createFireflies,
  createGlitter,
  createGulls,
  createHelm,
  createShell,
  createSparkle,
  createSwingingChains,
} from '@src/game/scenes/level/places/life';
import { SCENERY } from '@src/game/scenes/level/places/parts';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';

const TILE = 32;
beforeEach(loadGameAssets);

/** Only these nodes, on a plain background. All numbers are in tiles. */
function show(nodes: Node2D[], [x, y, width, height]: number[]) {
  const game = new Game();
  const scene = new Scene();
  nodes.forEach(node => scene.addChild(node));
  game.load(scene);
  game.renderer.setViewport(
    new Vector(width * TILE, height * TILE),
    new Vector(x * TILE, y * TILE)
  );
  game.step();
  return game;
}

const getPixels = ({ canvas }: Game) =>
  canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;

/** The area with something in it, in pixels of the canvas */
function getBounds(game: Game) {
  const pixels = getPixels(game);
  const { width } = game.canvas;
  const [xs, ys]: number[][] = [[], []];
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] === 0) continue;
    xs.push(((i - 3) / 4) % width);
    ys.push(Math.floor(i / 4 / width));
  }
  if (xs.length === 0) return undefined;
  const least = (values: number[]) => values.reduce((a, b) => Math.min(a, b));
  const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b));
  return { left: least(xs), right: most(xs), top: least(ys), bottom: most(ys) };
}

describe('Every place', () => {
  const PLACES: [string, () => LevelPlace][] = [
    ['jetty', createJetty],
    ['beach', createBeach],
    ['cave', createCave],
    ['lookout', createLookout],
    ['temple', createTemple],
    ['sandbanks', createSandbanks],
    ['deck', createDeck],
    ['hold', createHold],
    ['gun deck', createGunDeck],
    ['chamber', createChamber],
  ];

  it.each(PLACES)('has something that moves (%s)', (_, create) => {
    const place = create();
    const scene = new Scene();
    place.build(scene);
    const game = new Game();
    game.load(scene);
    const { x, y, width, height } = place.arrangements.computer.focus;
    game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
    game.step();
    const before = getPixels(game);
    game.step(90);
    const after = getPixels(game);
    let changed = 0;
    for (let i = 0; i < before.length; i += 4) {
      if (
        before[i] !== after[i] ||
        before[i + 1] !== after[i + 1] ||
        before[i + 2] !== after[i + 2]
      ) {
        changed += 1;
      }
    }
    expect(changed).toBeGreaterThan(50);
    // But so little that it distracts nobody
    expect(changed / (before.length / 4)).toBeLessThan(0.06);
  });
});

describe('Light on the sea', () => {
  const getPlaces = (parts: Node2D[]) => parts.map(({ position }) => position);

  it('stays where it is, but passes a ship that sails', () => {
    const still = createGlitter();
    const [passing] = createGlitter(9);
    const moving = [...passing.children] as Node2D[];
    const game = show([...still, passing], [0, 12, 8, 4]);
    const before = getPlaces(still);
    const start = getPlaces(moving);
    game.step(60 * 10);
    expect(getPlaces(still)).toEqual(before);
    getPlaces(moving).forEach(({ x, y }, i) => {
      expect(x).toBeCloseTo(start[i].x - 90, 0);
      expect(y).toBe(start[i].y);
    });
  });

  it('comes back from the other side, for as long as one plays', () => {
    const [passing] = createGlitter(9);
    const parts = [...passing.children] as Node2D[];
    const game = show([passing], [0, 12, 8, 4]).withoutDrawing();
    for (let minute = 0; minute < 10; minute += 1) {
      const before = getPlaces(parts);
      game.step(1, 60_000);
      getPlaces(parts).forEach(({ x }, i) => {
        // It starts again behind the right end, 9 pixels per second ago
        if (x > before[i].x) {
          expect(x).toBeGreaterThanOrEqual(SCENERY.right * TILE - 9 * 60);
        }
        expect(x).toBeGreaterThanOrEqual((SCENERY.left - 10) * TILE);
        expect(x).toBeLessThanOrEqual(SCENERY.right * TILE);
      });
    }
  });
});

describe('Gulls', () => {
  it('fly in both directions, and stay at their height', () => {
    // Two from the left
    const left = show([createGulls(2)], [3, 0, 12, 6]);
    const start = getBounds(left)!;
    left.step(60 * 6);
    expect(getBounds(left)!.left).toBeGreaterThan(start.left + 60);
    // One from the right, lower down
    const right = show([createGulls(2)], [18, 0, 12, 6]);
    const before = getBounds(right)!;
    right.step(60 * 6);
    const after = getBounds(right)!;
    expect(after.left).toBeLessThan(before.left - 45);
    expect(after.top).toBeGreaterThan(3 * TILE);
    expect(after.bottom).toBeLessThan(4 * TILE);
  });
});

describe('Water in a cave', () => {
  it('drips from the ceiling to the ground, again and again', () => {
    const game = show([createDrip(1, 0, 8)], [0, 0, 2, 8]);
    let falls = 0;
    let last = -1;
    for (let i = 0; i < 60 * 18; i += 2) {
      game.step(2);
      const bounds = getBounds(game);
      if (!bounds) continue;
      const { top, bottom, left, right } = bounds;
      expect(bottom).toBeLessThan(8 * TILE);
      if (right === left) {
        // One drop, which only goes down
        if (bottom > 3) expect(top).toBeGreaterThanOrEqual(last);
        last = bottom > 3 ? top : -1;
      } else {
        // The spray, at the ground
        expect(top).toBeGreaterThan(8 * TILE - 5);
        if (last >= 0) falls += 1;
        last = -1;
      }
    }
    expect(falls).toBe(3); // Every 6 seconds
  });
});

describe('Things that do something now and then', () => {
  const getFrames = (sprite: AnimatedSprite, game: Game, seconds: number) => {
    const seen = new Set<unknown>();
    for (let i = 0; i < seconds * 60; i += 1) {
      game.step();
      seen.add(sprite.currentFrame!.texture);
    }
    return seen.size;
  };

  it.each([
    ['a shell', () => createShell(2, 2, 9), 9],
    ['a helm', () => createHelm(2, 2), 6],
    ['gold', () => createSparkle(2, 1, 5), 5],
  ] as const)('rest most of the time (%s)', (_, create, rest) => {
    const thing = create();
    const game = show([thing], [0, 0, 4, 3]).withoutDrawing();
    expect(getFrames(thing, game, rest - 0.5)).toBe(1);
    expect(getFrames(thing, game, 1.5)).toBeGreaterThan(3);
    // They start again
    while (thing.currentFrame !== thing.animation.frames[0]) game.step();
    expect(getFrames(thing, game, rest - 0.5)).toBe(1);
    expect(getFrames(thing, game, 1.5)).toBeGreaterThan(3);
  });

  it('do not change the art they are made of', () => {
    const shells = [createShell(1, 1, 2), createShell(1, 1, 20)];
    const [short, long] = shells.map(({ animation }) => animation);
    expect(short.frames[0].duration).toBe(2000);
    expect(long.frames[0].duration).toBe(20_000);
    expect(short.duration).toBe(long.duration - 18_000);
  });
});

describe('Everything that lives in the levels', () => {
  it('is drawn as designed', async () => {
    const nodes = [
      createGulls(0.5),
      ...createGlitter(9),
      createDrip(0.6, 0, 5),
      createShell(3, 5, 1),
      createHelm(5.5, 5),
      createSparkle(7, 4.5, 1),
      createDust(10, 2),
      createFireflies(8, 12, 5),
      ...createSwingingChains(0, [10.8, 'Big'], [11.4, 'Small']),
    ];
    const [width, height, rows] = [12, 5, 6];
    const sheet = document.createElement('canvas');
    sheet.width = width * TILE;
    sheet.height = height * TILE * rows;
    const context = sheet.getContext('2d')!;
    context.fillStyle = '#5b6a8c';
    context.fillRect(0, 0, sheet.width, sheet.height);
    const game = show(nodes, [0, 0, width, height]);
    for (let row = 0; row < rows; row += 1) {
      game.step(row ? 11 : 72);
      context.drawImage(game.canvas, 0, row * height * TILE);
    }
    await expectGolden(sheet, 'game/level-life');
  });
});
