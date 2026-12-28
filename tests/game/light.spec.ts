import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Scene, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import { Platform, SpriteButton, Tag } from '@game/entities';
import { LevelLight } from '@game/light';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene } from '@game/scenes';
import { DeviceSettings } from '@game/settings';
import SolutionBoard from '@src/game/scenes/level/SolutionBoard';
import Sky, { HORIZON } from '@src/game/scenes/menu/island/Sky';
import { FRAME } from '@tests/helpers/frameClock';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { copyCanvas, expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';
import { pixelAt } from '@tests/helpers/pixels';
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
  const light = new LevelLight(game.renderer, { isForced });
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

/** Reads what lies over a point of the scene, right after drawing it */
function readLight({ game, light }: Started) {
  game.step();
  const copy = copyCanvas(light['overlay']!.canvas);
  const { x, y } = game.renderer['origin'];
  return (at: { x: number; y: number }) => pixelAt(copy, at.x - x, at.y - y);
}
/** The same for the picture that the shader gets */
function readMask({ game, light }: Started) {
  game.step();
  const copy = copyCanvas(light['mask'].canvas);
  const { x, y } = game.renderer['origin'];
  return (at: { x: number; y: number }) =>
    pixelAt(copy, Math.floor(at.x - x), Math.floor(at.y - y))
      .slice(0, 3)
      .join();
}
const middleOf = ({
  position,
  width,
  height,
}: {
  position: Vector;
  width: number;
  height: number;
}) => position.add(new Vector(width / 2, height / 2));

/** Average of an area, because the light has patterns */
function average(
  read: (at: { x: number; y: number }) => number[],
  left: number,
  top: number,
  channel: number
) {
  let sum = 0;
  for (let y = 0; y < 12; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      sum += read({ x: left + x, y: top + y })[channel];
    }
  }
  return sum / 144;
}
const RED = 0;
const ALPHA = 3;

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
    expect(read(scene.light!.sun)).toBe(NOTHING);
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
    const { canvas } = started.light['overlay']!;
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
    const { game, light } = start();
    const picture = copyCanvas(game.canvas);
    picture.getContext('2d')!.drawImage(light['overlay']!.canvas, 0, 0);
    await expectGolden(picture, 'game/level-jetty-light');
  });

  it('is brightest around the sun', () => {
    const started = start();
    const read = readLight(started);
    const { x, y } = started.scene.light!.sun;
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

  it('is only in the levels that have some', () => {
    const started = start(10);
    expect(isLit(started)).toBe(true);
    const overlay = started.light['overlay'];
    started.enter(11);
    expect(isLit(started)).toBe(false);
    started.enter(3);
    expect(isLit(started)).toBe(true);
    expect(started.light['overlay']).toBe(overlay);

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
    const lost = started.light['overlay']!;
    lost['_isLost'] = true;
    lost.hide();
    started.game.step();
    expect(isLit(started)).toBe(false);
    started.enter(2);
    expect(started.light['overlay']).not.toBe(lost);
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

describe('The setting for the light', () => {
  it('is only in levels that have some', () => {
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
