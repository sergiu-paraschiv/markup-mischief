import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Scene, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import { Platform, SpriteButton, Tag } from '@game/entities';
import { GameLight } from '@game/light';
import { MAX_LAMPS, MAX_PORTHOLES } from '@src/game/light/lampShader';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene } from '@game/scenes';
import { DeviceSettings } from '@game/settings';
import SolutionBoard from '@src/game/scenes/level/SolutionBoard';
import Sky, { HORIZON } from '@src/game/scenes/menu/island/Sky';
import { FRAME } from '@tests/helpers/frameClock';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';
import {
  ALPHA,
  average,
  getLitPicture,
  middleOf,
  overlayOf,
  readLight,
  readMask,
  RED,
} from '@tests/helpers/light';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const noop = () => undefined;
const forget = () => {
  DeviceSettings['instance'] = undefined;
};
const settings = () => DeviceSettings.getInstance();

beforeEach(async () => {
  localStorage.clear();
  forget();
  LevelProgressionManager['instance'] = undefined as never;
  GlobalContext.set('deviceInfo', { isMobile: false });
  await loadGameAssets();
  seedRandom(7);
});

/** With the light, like the app does it */
function start(level = 9, { mode = 'html' as GameMode, isForced = true } = {}) {
  const game = new Game();
  const light = new GameLight(game.renderer, { isForced });
  const enter = (next: number) => {
    const scene = new GameLevelScene(mode, next, { onNext: noop });
    game.load(scene, true);
    const { x, y, width, height } = scene.focus;
    game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
    game.step(60);
    light.enter(scene);
    game.step();
    return scene;
  };
  const scene = enter(level);
  return { game, light, scene, enter };
}
type Started = ReturnType<typeof start>;

const isLit = ({ game }: Started) =>
  game.root.querySelectorAll('canvas + canvas').length > 0 &&
  game.canvas.nextSibling instanceof HTMLCanvasElement &&
  game.canvas.nextSibling.getContext('webgl') !== null;

/** Where it is on the jetty */
function getSun(scene: GameLevelScene) {
  const { light } = scene;
  if (light?.kind !== 'sun') throw new Error('No sun');
  return light.sun;
}

const findButton = (scene: Scene, name: string) =>
  Query.childrenByType(SpriteButton, scene).find(
    button => nameOf(button.getButtonElement()) === name
  );
const press = (scene: Scene, name: string) =>
  findButton(scene, name)!.getButtonElement().click();
function openSettings({ game, scene }: Started) {
  game.tap('Escape');
  press(scene, 'Settings');
  game.step();
}

describe('What the light falls on', () => {
  const THING = '255,0,0';
  const CONTROL = '0,0,255';
  const NOTHING = '0,0,0';

  it('are things and clouds, but not tags, and nothing at the controls', () => {
    const started = start();
    const { scene } = started;
    const read = readMask(started);
    const [tag] = Query.childrenByType(Tag, scene);
    expect(read(middleOf(tag))).toBe('255,255,0');
    const [platform] = Query.childrenByType(Platform, scene);
    expect(read(platform.position.add(new Vector(40, 4)))).toBe(THING);
    const [board] = Query.childrenByType(SolutionBoard, scene);
    expect(read(middleOf(board))).toBe(CONTROL);
    const menuButton = scene['uiManager']!['menuButton']!.parent as Node2D;
    expect(read(middleOf(menuButton))).toBe(CONTROL);
    const { position, dimensions } = scene['player1']!.collider;
    const { width, height } = dimensions;
    expect(read(middleOf({ position, width, height }))).toBe(THING);
    // On the horizon there are always clouds, and none at the sun
    expect(read({ x: 300, y: HORIZON - 8 })).toBe('115,0,0');
    expect(read(getSun(scene))).toBe(NOTHING);
    // One of the posts of the board, below the tabs
    const near = Array.from({ length: 32 }, (_, x) =>
      read({ x: board.position.x + x, y: 412 })
    );
    expect(near).toContain(THING);
  });

  it('is a tag also while it moves', () => {
    const started = start();
    const [tag] = Query.childrenByType(Tag, started.scene);
    const before = middleOf(tag);
    tag.position = tag.position.add(new Vector(0, -64));
    const read = readMask(started);
    expect(read(before)).not.toBe('255,255,0');
    expect(read(middleOf(tag))).toBe('255,255,0');
  });

  it('is never a menu or a balloon, from its first frame on', () => {
    const started = start();
    const { game, scene } = started;
    game.step(20);
    game.tap('Escape');
    const menu = scene['uiManager']!['pauseMenu']!;
    expect(readMask(started)(middleOf(menu))).toBe(CONTROL);
    game.tap('Escape');
    expect(readMask(started)(middleOf(menu))).not.toBe(CONTROL);
  });

  it('fits when another part of the scene is shown', () => {
    const started = start();
    const { game, scene } = started;
    const [tag] = Query.childrenByType(Tag, scene);
    game.renderer.setViewport(new Vector(300, 200), new Vector(200, 380));
    const read = readMask(started);
    expect(read(middleOf(tag))).toBe('255,255,0');
    const { canvas } = overlayOf(started)!;
    expect([canvas.width, canvas.height]).toEqual([300, 200]);
  });

  it('are clouds where they are now', () => {
    const started = start();
    const [sky] = Query.childrenByType(Sky, started.scene);
    const draw = vi.spyOn(sky, 'drawClouds');
    started.game.step(60);
    // Once for each frame, and a few times for the shadows
    expect(draw.mock.calls.length).toBeGreaterThan(60 + 2);
    expect(draw.mock.calls.length).toBeLessThan(60 + 7);
  });
});

describe('The light', () => {
  it('is drawn as designed', async () => {
    await expectGolden(getLitPicture(start()), 'game/level-jetty-light');
  });

  it('is brightest around the sun', () => {
    const started = start();
    const read = readLight(started);
    const { x, y } = getSun(started.scene);
    expect(average(read, x + 24, y, RED)).toBeGreaterThan(
      average(read, x + 250, y - 40, RED) + 20
    );
  });

  it('has no shadows', () => {
    const started = start();
    const { scene, game } = started;
    // Without the glitter, on the right of the sea
    const at = new Vector(420, 440);
    const around = [
      [-14, 0],
      [70, 0],
      [70, 30],
      [30, 34],
    ].map(([x, y]) => at.add(new Vector(x, y)));
    const look = () => {
      const read = readLight(started);
      return around.map(({ x, y }) => average(read, x, y, ALPHA));
    };
    for (const node of [...Query.childrenByType(Platform, scene)]) {
      node.remove();
    }
    const [tag, ...others] = [...Query.childrenByType(Tag, scene)];
    others.forEach(other => other.remove());
    game.physics.pause = true;
    tag.position = new Vector(0, 0);
    const before = look();
    tag.position = at;
    expect(look()).toEqual(before);
  });

  it('leaves dust and bubbles alone', () => {
    const started = start();
    const { game, scene } = started;
    const player = scene['player1']!;
    game.press('ArrowRight');
    game.step(12);
    const [dust] = player.effects;
    expect(dust.children).toHaveLength(1);
    player.showExclamation();
    expect(player.effects).toHaveLength(2);
    const effects = vi.spyOn(game.renderer, 'drawInPlace');
    game.step();
    const drawn = effects.mock.calls.map(([, item]) => item);
    expect(drawn).toContain(player.figure);
    expect(drawn).not.toContain(player);
    // What is drawn as an effect gets no light at all
    const { effects: layer } = started.light['mask']['layers'];
    const { data } = layer.context.getImageData(
      0,
      0,
      layer.canvas.width,
      layer.canvas.height
    );
    const colors = new Set<string>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 0) colors.add(data.slice(i, i + 3).join());
    }
    expect([...colors]).toEqual(['0,0,255']);
  });

  it('has only a few slow glints on the sea away from the sun', () => {
    const started = start();
    // His balloon would cover them
    started.scene['guide']!.isQuiet = true;
    started.game.step();
    const WIDTH = 65;
    const HEIGHT = 80;
    const look = () => {
      const read = readLight(started);
      const lights: number[] = [];
      for (let y = 0; y < HEIGHT; y += 1) {
        for (let x = 0; x < WIDTH; x += 1) {
          lights.push(read({ x: 545 + x, y: HORIZON + 4 + y })[RED]);
        }
      }
      return lights;
    };
    let before = look();
    let changed = 0;
    // Six seconds, five looks in each
    for (let i = 0; i < 30; i += 1) {
      started.game.step(12);
      const now = look();
      const jumps = now.filter((light, k) => Math.abs(light - before[k]) > 60);
      expect(jumps.length / now.length).toBeLessThan(0.005);
      if (now.some((light, k) => light !== before[k])) changed += 1;
      before = now;
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('is not on the board and the controls', () => {
    const started = start();
    const read = readLight(started);
    const [board] = Query.childrenByType(SolutionBoard, started.scene);
    const { x, y } = middleOf(board);
    for (const channel of [RED, ALPHA]) {
      expect(average(read, x - 40, y - 20, channel)).toBe(0);
    }
  });

  it('makes no tag darker', () => {
    const started = start();
    const read = readLight(started);
    for (const tag of Query.childrenByType(Tag, started.scene)) {
      expect(read(middleOf(tag))[ALPHA]).toBe(0);
    }
  });

  it('moves on the water', () => {
    const started = start();
    const row = (read: ReturnType<typeof readLight>) =>
      Array.from({ length: 60 }, (_, x) =>
        read({ x: 170 + x, y: HORIZON + 20 }).join()
      ).join(';');
    const before = row(readLight(started));
    started.game.step(60);
    expect(row(readLight(started))).not.toBe(before);
  });

  it('is only in story mode, and not in other scenes', () => {
    const started = start(10);
    expect(isLit(started)).toBe(true);
    const overlay = overlayOf(started);
    started.enter(3);
    expect(isLit(started)).toBe(true);
    expect(overlayOf(started)).toBe(overlay);

    const menu = new Scene();
    started.game.load(menu);
    started.light.enter(menu);
    started.game.step();
    expect(isLit(started)).toBe(false);

    settings().playStyle = 'minimal';
    started.enter(3);
    expect(isLit(started)).toBe(false);
  });

  it('comes back in the next level after the card was taken away', () => {
    const started = start(1);
    const lost = overlayOf(started)!;
    lost['_isLost'] = true;
    lost.hide();
    started.game.step();
    expect(isLit(started)).toBe(false);
    started.enter(2);
    expect(overlayOf(started)).not.toBe(lost);
    expect(isLit(started)).toBe(true);
  });

  it('is not there without a graphics card, and there is no setting', () => {
    const started = start(9, { isForced: false });
    expect(isLit(started)).toBe(false);
    openSettings(started);
    expect(findButton(started.scene, 'Pixel')).toBeDefined();
    expect(findButton(started.scene, 'Off')).toBeUndefined();
    // And nobody tries that again for each level
    const create = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    started.enter(10);
    expect(create.mock.calls.some(([type]) => type === 'webgl')).toBe(false);
  });
});

describe('The lamps in the hold', () => {
  const startHold = (level = 25) => {
    const started = start(level, { mode: 'css' });
    const { light } = started.scene;
    if (light?.kind !== 'lamps') throw new Error('No lamps');
    return { ...started, lamps: light };
  };

  it('are drawn as designed', async () => {
    await expectGolden(getLitPicture(startHold()), 'game/level-hold-light');
  });

  it('light the dark room around them', () => {
    const started = startHold();
    const read = readLight(started);
    const [lantern] = started.lamps.lamps;
    // Beside it, so that it is not the lantern itself
    const x = Math.round(lantern.x) - 26;
    const y = lantern.y - 6;
    expect(average(read, x, y, ALPHA)).toBeLessThan(15);
    expect(average(read, x, y, RED)).toBeGreaterThan(40);
    // Below the board, far from all of them
    expect(average(read, 23.5 * 32, 13 * 32, ALPHA)).toBeGreaterThan(90);
  });

  it('let day in through the portholes', () => {
    const started = startHold();
    const read = readLight(started);
    expect(started.lamps.portholes).toHaveLength(2);
    for (const { x, y } of started.lamps.portholes!) {
      const inBeam = average(read, x - 30, y + 18, ALPHA);
      // As far away on the other side
      expect(inBeam).toBeLessThan(average(read, x + 18, y + 18, ALPHA) - 10);
      expect(read({ x, y })[ALPHA]).toBe(0);
    }
  });

  it('make tags only a little darker, and no controls', () => {
    const started = startHold();
    const read = readLight(started);
    const { scene } = started;
    for (const tag of Query.childrenByType(Tag, scene)) {
      expect(read(middleOf(tag))[ALPHA]).toBeLessThan(40);
    }
    const [board] = Query.childrenByType(SolutionBoard, scene);
    const menuButton = scene['uiManager']!['menuButton']!.parent as Node2D;
    for (const control of [board, menuButton]) {
      expect(read(middleOf(control))).toEqual([0, 0, 0, 0]);
    }
  });

  it('sway slowly, a few pixels at most', () => {
    const { game, lamps } = startHold();
    const seen = lamps.lamps.map(({ x }) => ({ min: x, max: x, last: x }));
    // Seven seconds, a bit more than once back and forth
    for (let i = 0; i < 7 * 60; i += 1) {
      game.step();
      lamps.lamps.forEach(({ x }, k) => {
        const one = seen[k];
        expect(Math.abs(x - one.last)).toBeLessThan(0.1);
        one.min = Math.min(one.min, x);
        one.max = Math.max(one.max, x);
        one.last = x;
      });
    }
    const [upstairs, downstairs, standing, ...candles] = seen.map(
      ({ min, max }) => max - min
    );
    expect(upstairs).toBeGreaterThan(3);
    expect(upstairs).toBeLessThan(10);
    expect(downstairs).toBeGreaterThan(0.5);
    expect(downstairs).toBeLessThan(upstairs);
    expect([standing, ...candles]).toEqual([0, 0, 0]);
  });

  it('hang elsewhere on upright phones', () => {
    const { scene, lamps } = startHold();
    const before = lamps.lamps.map(({ y }) => y);
    scene['place'].adapt!('upright');
    expect(lamps.lamps).toHaveLength(before.length);
    // One is above the board, with the teacher
    expect(Math.min(...lamps.lamps.map(({ y }) => y))).toBeLessThan(0);
    expect(lamps.room.y).toBeLessThan(-6 * 32);
    scene['place'].adapt!('computer');
    expect(Math.min(...lamps.lamps.map(({ y }) => y))).toBeGreaterThan(0);
  });

  it('are another kind of light, and each kind is made once', () => {
    const started = startHold(21);
    const { light } = started;
    const overlay = overlayOf({ light });
    const sunny = new GameLevelScene('html', 1, { onNext: noop });
    started.game.load(sunny, true);
    light.enter(sunny);
    started.game.step();
    expect(isLit(started)).toBe(true);
    expect(overlayOf({ light })).not.toBe(overlay);
    expect(overlay!.canvas.isConnected).toBe(false);
    started.enter(30);
    expect(overlayOf({ light })).toBe(overlay);
    expect(isLit(started)).toBe(true);
  });

  it('light the floor between the two like the platforms', () => {
    const started = startHold();
    const read = readMask(started);
    const [platform] = Query.childrenByType(Platform, started.scene);
    const inPlatform = platform.position.add(new Vector(40, 4));
    expect(read(inPlatform)).toBe('255,0,0');
    expect(read({ x: inPlatform.x, y: 11 * 32 + 4 })).toBe('255,0,0');
  });

  it('have a setting, too', () => {
    const started = startHold();
    openSettings(started);
    press(started.scene, 'Off');
    started.game.step(30);
    expect(isLit(started)).toBe(false);
    // The lanterns still hang there
    expect(started.lamps.lamps).toHaveLength(5);
  });
});

const SCREENS = {
  computer: undefined,
  sideways: [844, 390],
  upright: [390, 844],
};
function useScreen(kind: keyof typeof SCREENS) {
  const size = SCREENS[kind];
  GlobalContext.set('deviceInfo', { isMobile: size !== undefined });
  if (size) {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(size[0]);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(size[1]);
  }
}

/** All that the players see on their way */
const PLACES = [
  ['jetty', 'html', 9, 'sun'],
  ['beach', 'html', 15, 'sun'],
  ['cave', 'html', 25, 'lamps'],
  ['lookout', 'html', 35, 'sun'],
  ['temple', 'html', 45, 'sun'],
  ['sandbanks', 'css', 5, 'sun'],
  ['deck', 'css', 15, 'sun'],
  ['hold', 'css', 25, 'lamps'],
  ['gun-deck', 'css', 35, 'lamps'],
  ['chamber', 'css', 45, 'lamps'],
] as const;

describe.each(PLACES)('The light of the %s', (name, mode, level, kind) => {
  it('is drawn as designed', async () => {
    const started = start(level, { mode });
    expect(isLit(started)).toBe(true);
    expect(started.scene.light!.kind).toBe(kind);
    await expectGolden(getLitPicture(started), `game/level-${name}-light`);
  });

  it.each(['computer', 'sideways', 'upright'] as const)(
    'is where one can see it: %s',
    device => {
      useScreen(device);
      const started = start(level, { mode });
      const { scene } = started;
      const light = scene.light!;
      const { x, y, width, height } = scene.focus;
      const isInView = (at: { x: number; y: number }) =>
        at.x > x && at.x < x + width && at.y > y && at.y < y + height;
      if (light.kind === 'sun') {
        const { sun } = light;
        expect(isInView(sun)).toBe(true);
        // No board, sign, platform or palm in front of its middle. A tag is
        // fine, because players take it away.
        expect(['0,0,0', '115,0,0', '255,255,0']).toContain(
          readMask(started)(sun)
        );
        return;
      }
      const { lamps, portholes = [] } = light;
      expect(lamps.length).toBeLessThanOrEqual(MAX_LAMPS);
      expect(portholes.length).toBeLessThanOrEqual(MAX_PORTHOLES);
      expect(lamps.filter(isInView).length).toBeGreaterThanOrEqual(3);
    }
  );

  it('leaves the words as they are', () => {
    const started = start(level, { mode });
    const { scene } = started;
    const read = readLight(started);
    const [board] = Query.childrenByType(SolutionBoard, scene);
    const menuButton = scene['uiManager']!['menuButton']!.parent as Node2D;
    for (const control of [board, menuButton]) {
      expect(read(middleOf(control))).toEqual([0, 0, 0, 0]);
    }
    for (const tag of Query.childrenByType(Tag, scene)) {
      expect(read(middleOf(tag))[ALPHA]).toBeLessThan(40);
    }
  });
});

describe('The sun', () => {
  const lightOf = (level: number) => {
    const started = start(level);
    const { x, y } = getSun(started.scene);
    // High above it, where nothing else is
    return average(readLight(started), x + 40, y - 110, ALPHA);
  };

  it('is lower in the temple, where the rest is darker', () => {
    expect(lightOf(45)).toBeGreaterThan(lightOf(15) + 10);
  });

  it('does not shine on what is half see-through on a button', () => {
    // The ship is behind it, and further back the sea
    useScreen('upright');
    const started = start(15, { mode: 'css' });
    const button = started.scene['uiManager']!['menuButton']!.parent as Node2D;
    const { x, y } = button.position;
    const read = readLight(started);
    // All around it
    for (let i = -3; i < button.height + 3; i += 1) {
      for (const left of [x - 1, x, x + 1, x + 2]) {
        expect(read({ x: left, y: y + i })[RED]).toBeLessThan(80);
      }
    }
  });
});

describe('The setting for the light', () => {
  it('is only in levels that have some', () => {
    settings().playStyle = 'minimal';
    const started = start(11);
    openSettings(started);
    expect(findButton(started.scene, 'Off')).toBeUndefined();
  });

  it('switches it off and on, with a short change', () => {
    const started = start();
    openSettings(started);
    const { game, scene, light } = started;
    press(scene, 'Off');
    game.step(12);
    expect(light['strength']).toBeGreaterThan(0.2);
    expect(light['strength']).toBeLessThan(0.8);
    game.step(20);
    expect(isLit(started)).toBe(false);
    press(scene, 'On');
    game.step(12);
    expect(isLit(started)).toBe(true);
    expect(light['strength']).toBeLessThan(0.8);
    game.step(20);
    expect(light['strength']).toBe(1);
  });

  it('is remembered', () => {
    const started = start();
    openSettings(started);
    press(started.scene, 'Off');
    forget();
    const again = start();
    expect(isLit(again)).toBe(false);
    openSettings(again);
    press(again.scene, 'On');
    again.game.step(30);
    expect(isLit(again)).toBe(true);
  });
});

describe('On a slow computer', () => {
  /** @param ms How long one frame takes */
  const run = ({ game }: Started, seconds: number, ms: number) => {
    // The processor draws the light here, so that many frames take long
    game.renderer.setViewport(new Vector(64, 64), new Vector(200, 300));
    game.step(Math.ceil((seconds * 1000) / ms), ms);
  };

  it('the light goes off by itself, also the next time', () => {
    const started = start();
    run(started, 8, 1000 / 40);
    expect(isLit(started)).toBe(false);
    expect(settings().isLightChosen).toBe(false);
    forget();
    expect(isLit(start())).toBe(false);
  });

  it('it stays when the player wants it', () => {
    const started = start();
    run(started, 8, 100);
    expect(isLit(started)).toBe(false);
    openSettings(started);
    press(started.scene, 'On');
    run(started, 8, 100);
    expect(isLit(started)).toBe(true);
  });

  it.each([FRAME, 1000 / 50])('it stays with %f ms per frame', ms => {
    const started = start();
    run(started, 8, ms);
    expect(isLit(started)).toBe(true);
  });
});
