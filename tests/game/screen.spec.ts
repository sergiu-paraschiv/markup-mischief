import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import type { DeviceInfo } from '@engine/utils';
import { SpriteButton, Tag } from '@game/entities';
import {
  GameLevelScene,
  LoginScene,
  MenuScene,
  RegisterScene,
} from '@game/scenes';
import {
  fitScreen,
  focusOnCenter,
  getFocus,
  TOUCH_KEYS,
  type Rect,
} from '@game/screen';
import { StepTrail, Text } from '@gui';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const LEVEL: Rect = { x: 8, y: 4, width: 752, height: 504 };
const ALL = { width: 768, height: 512 };
const noop = () => undefined;

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width - 0.01 &&
  b.x < a.x + a.width - 0.01 &&
  a.y < b.y + b.height - 0.01 &&
  b.y < a.y + a.height - 0.01;
const inside = (a: Rect, b: Rect) =>
  a.x >= b.x - 0.01 &&
  a.y >= b.y - 0.01 &&
  a.x + a.width <= b.x + b.width + 0.01 &&
  a.y + a.height <= b.y + b.height + 0.01;
const rectOf = ({ position, width, height, globalScale }: Node2D): Rect => ({
  x: position.x,
  y: position.y,
  width: width * globalScale,
  height: height * globalScale,
});

/** Every window from a small phone to a 4K screen, both ways round */
const SCREENS = [320, 375, 480, 667, 768, 844, 1024, 1366, 1920, 3840].flatMap(
  width =>
    [320, 331, 390, 568, 657, 698, 954, 1080, 2160].map(height => ({
      width,
      height,
    }))
);

describe('fitScreen', () => {
  it('shows the whole focus on every screen, as big as possible', () => {
    for (const screen of SCREENS) {
      const { canvas, view, zoom } = fitScreen(screen, LEVEL);
      const name = `${screen.width}x${screen.height}`;
      expect(inside(canvas, { x: 0, y: 0, ...screen }), name).toBe(true);
      // Less than a pixel can be lost to rounding
      const { x, y, width, height } = LEVEL;
      const almost = {
        x: x + 1,
        y: y + 1,
        width: width - 2,
        height: height - 2,
      };
      expect(inside(almost, view), name).toBe(true);
      expect(zoom, name).toBeCloseTo(
        Math.min(screen.width / width, screen.height / height)
      );
    }
  });

  it('never puts touch buttons on the board, each other or off the screen', () => {
    for (const screen of SCREENS) {
      const { canvas, touchButtons } = fitScreen(screen, LEVEL, {
        touch: true,
      });
      const name = `${screen.width}x${screen.height}`;
      expect(touchButtons.map(b => b.key).sort(), name).toEqual(
        Object.values(TOUCH_KEYS).sort()
      );
      touchButtons.forEach((button, i) => {
        expect(inside(button, { x: 0, y: 0, ...screen }), name).toBe(true);
        expect(overlap(button, canvas), name).toBe(false);
        expect(button.width, name).toBeGreaterThanOrEqual(44);
        for (const other of touchButtons.slice(i + 1)) {
          expect(overlap(button, other), name).toBe(false);
        }
      });
    }
  });

  it('puts them where they cost the least size', () => {
    const board = (width: number, height: number) =>
      fitScreen({ width, height }, LEVEL, { touch: true }).canvas;
    expect(board(844, 390).y).toBeLessThan(5); // beside, on a phone
    expect(board(844, 390).x).toBeGreaterThan(100);
    expect(board(1024, 698).x).toBeLessThan(5); // below, on a tablet
    expect(board(390, 664).x).toBeLessThan(5);
  });

  it('has room for tiny screens too', () => {
    const { zoom, canvas, touchButtons } = fitScreen(
      { width: 60, height: 40 },
      LEVEL,
      { touch: true }
    );
    expect(zoom).toBeGreaterThan(0);
    expect(canvas.width).toBeGreaterThan(0);
    expect(touchButtons).toHaveLength(5);
  });

  it('can limit the zoom and keep pixels equally big', () => {
    const screen = { width: 1000, height: 1000 };
    const focus = { x: 0, y: 0, width: 300, height: 300 };
    const zoom = (options: object) => fitScreen(screen, focus, options).zoom;
    expect(zoom({ maxZoom: 2 })).toBe(2);
    expect(zoom({ wholePixels: true })).toBe(3);
    expect(zoom({ wholePixels: true, devicePixelRatio: 2 })).toBe(3);
    expect(zoom({ wholePixels: true, devicePixelRatio: 1.5 })).toBe(5 / 1.5);
    // Would vanish if rounded down
    const tiny = { width: 100, height: 100 };
    expect(fitScreen(tiny, focus, { wholePixels: true }).zoom).toBeCloseTo(
      1 / 3
    );
  });

  it('leaves nothing empty at the edges when pixels are equally big', () => {
    const focus = { x: 0, y: 0, width: 300, height: 200 };
    for (const [width, height] of [
      [1366, 768],
      [1001, 701],
    ]) {
      const { canvas } = fitScreen({ width, height }, focus, {
        wholePixels: true,
      });
      expect(canvas.x).toBeLessThanOrEqual(0);
      expect(canvas.y).toBeLessThanOrEqual(0);
      expect(canvas.x + canvas.width).toBeGreaterThanOrEqual(width);
      expect(canvas.y + canvas.height).toBeGreaterThanOrEqual(height);
    }
  });

  it('keeps the focus in the middle and pixels lined up', () => {
    const { view } = fitScreen({ width: 1000, height: 300 }, LEVEL);
    expect(Object.values(view).every(Number.isInteger)).toBe(true);
    expect(Math.abs(view.x + view.width / 2 - 384)).toBeLessThanOrEqual(1);
  });
});

describe('What a scene needs on screen', () => {
  beforeEach(async () => {
    await loadGameAssets();
    seedRandom(5);
  });
  const usePhone = () =>
    GlobalContext.set('deviceInfo', { isMobile: true } as DeviceInfo);

  it('is everything unless it says so', () => {
    const all = { x: 0, y: 0, ...ALL };
    expect(getFocus(undefined, ALL)).toEqual(all);
    expect(getFocus({}, ALL)).toEqual(all);
    expect(getFocus({ focus: LEVEL }, ALL)).toBe(LEVEL);
    expect(focusOnCenter(ALL, { width: 100, height: 50 }, 10)).toEqual({
      x: 324,
      y: 221,
      width: 120,
      height: 70,
    });
  });

  it.each(['computer', 'phone'])('has all menu buttons on a %s', device => {
    if (device === 'phone') usePhone();
    const callbacks = {
      onLoginSuccess: noop,
      onRegisterSuccess: noop,
      onLoginRequest: noop,
      onRegisterRequest: noop,
      onBack: noop,
    };
    const scenes = [
      new MenuScene([{ type: 'button', label: 'HTML Mode' }], {
        title: 'Menu',
        onBack: noop,
      }),
      new LoginScene(callbacks),
      new RegisterScene(callbacks),
    ];
    for (const scene of scenes) {
      new Game().load(scene);
      const buttons = Query.childrenByType(SpriteButton, scene);
      expect(buttons.length).toBeGreaterThan(1);
      for (const button of buttons) {
        expect(inside(rectOf(button), scene.focus)).toBe(true);
      }
    }
  });

  it.each(['computer', 'phone'])(
    'has the level buttons, away from the tags, on a %s',
    device => {
      if (device === 'phone') usePhone();
      const scene = new Game().load(new GameLevelScene('css', 50));
      expect(scene.focus).toEqual(LEVEL);

      const buttons = Query.childrenByType(SpriteButton, scene).filter(
        // Covers half of the board on purpose
        ({ width }) => width < 300
      );
      // The menu, the solution and the current result
      expect(buttons).toHaveLength(3);
      const sky = 9 * 32 - 20; // Tags stand on platforms below this
      const rocks = 20 * 32; // Right of the ground
      for (const button of buttons) {
        const { x, y, width, height } = rectOf(button);
        expect(inside({ x, y, width, height }, LEVEL)).toBe(true);
        expect(y + height <= sky || x >= rocks).toBe(true);
      }
      expect(overlap(rectOf(buttons[0]), rectOf(buttons[1]))).toBe(false);
      expect(Query.childrenByType(Tag, scene).length).toBeGreaterThan(20);
    }
  );
});

describe('The menus in a level', () => {
  it.each([true, false])(
    'are twice as big, and fit (on a phone: %s)',
    async isMobile => {
      await loadGameAssets();
      GlobalContext.set('deviceInfo', { isMobile } as DeviceInfo);
      const game = new Game();
      const scene = game.load(new GameLevelScene('html', 13));
      const before = Query.childrenByType(SpriteButton, scene);
      const find = (label: string) =>
        Query.childrenByType(SpriteButton, scene).find(
          button => button.getButtonElement().ariaLabel === label
        )!;
      game.step();
      for (const label of ['Menu', 'Settings']) {
        find(label).activate();
        const buttons = Query.childrenByType(SpriteButton, scene).filter(
          button => !before.includes(button)
        );
        expect(buttons.length).toBeGreaterThan(2);
        for (const button of buttons) {
          expect(button.globalScale).toBe(2);
          expect(inside(rectOf(button), LEVEL)).toBe(true);
        }
      }
    }
  );
});

describe('The signs in a level on an upright phone', () => {
  it('are three times as big, because the level is so small there', async () => {
    await loadGameAssets();
    GlobalContext.set('deviceInfo', { isMobile: true });
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(664);
    for (const [open, count] of [
      ['showWinMenu', 2],
      ['showPauseMenu', 3],
    ] as const) {
      const scene = new Game().load(
        new GameLevelScene('html', 23, { onNext: noop, onMap: noop })
      );
      const before = Query.childrenByType(SpriteButton, scene);
      scene['uiManager']![open]();
      const buttons = Query.childrenByType(SpriteButton, scene).filter(
        button => !before.includes(button)
      );
      expect(buttons).toHaveLength(count);
      for (const button of buttons) {
        expect(button.globalScale).toBe(3);
        expect(inside(rectOf(button), LEVEL)).toBe(true);
      }
    }
  });
});

describe('The trail in a level', () => {
  const scale = 2;
  it.each(['computer', 'phone'])(
    'is under the floor, beside the name of the level, on a %s',
    async device => {
      await loadGameAssets();
      GlobalContext.set('deviceInfo', { isMobile: device === 'phone' });
      const scene = new Game().load(new GameLevelScene('html', 50));
      const [trail] = Query.childrenByType(StepTrail, scene);
      expect(trail.globalScale).toBe(scale);
      const place = rectOf(trail);
      const floor = 15 * 32; // What the characters stand on
      expect(place.y).toBeGreaterThan(floor);
      // The marks are 8 pixels high, in the middle
      const bottom = place.y + (trail.height / 2 + 4) * scale;
      expect(bottom).toBeLessThanOrEqual(LEVEL.y + LEVEL.height);
      expect(place.x).toBeGreaterThan(LEVEL.x);
      const name = Query.childrenByType(Text, scene).find(
        ({ text }) => text === 'LEVEL 50'
      )!;
      expect(overlap(place, rectOf(name))).toBe(false);
    }
  );
});

describe('Showing a part of the scene', () => {
  it('moves drawing, the mouse and page elements together', () => {
    const game = new Game();
    const scene = game.load(new MenuScene([]));
    const item = new Node2D(new Vector(100, 60));
    game.renderer.setZoom(2);
    game.renderer.setViewport(new Vector(50, 40), new Vector(90, 50));
    expect([game.canvas.width, game.canvas.style.width]).toEqual([50, '100px']);
    scene.addChild(item);
    const point = new Vector(20, 20);
    expect(game.renderer.globalToLocalPoint(point)).toEqual(item.position);
    expect(game.renderer.localToGlobalPoint(item.position)).toEqual(point);
  });
});
