import { OffscreenCanvas } from '@tests/helpers/oldBrowser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Vector } from '@engine/core';
import { Tag } from '@game/entities';
import type { GameMode } from '@game/progression';
import { GameLevelScene } from '@game/scenes';
import { DeviceSettings } from '@game/settings';
import {
  Toy,
  ToyCannon,
  ToyChest,
  ToyFlag,
} from '@src/game/scenes/level/places/toys';
import { Autopilot } from '@tests/helpers/autopilot';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const TILE = 32;
const SCREENS = {
  computer: [1366, 768, false],
  sideways: [844, 390, true],
  upright: [390, 844, true],
} as const;
type Screen = keyof typeof SCREENS;

function useScreen(screen: Screen) {
  const [width, height, isMobile] = SCREENS[screen];
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(height);
  GlobalContext.set('deviceInfo', { isMobile });
}

beforeEach(async () => {
  localStorage.clear();
  DeviceSettings['instance'] = undefined;
  await loadGameAssets();
  seedRandom(7);
});
afterEach(() => {
  vi.restoreAllMocks();
  GlobalContext.set('deviceInfo', { isMobile: false });
});

function play(
  mode: GameMode,
  level: number,
  { screen = 'computer' as Screen, draw = false } = {}
) {
  useScreen(screen);
  const game = draw ? new Game() : new Game().withoutDrawing();
  const scene = game.load(
    new GameLevelScene(mode, level, { finished: 0, onExit: vi.fn() }),
    true
  );
  game.step(60);
  const pilot = new Autopilot(game, scene);
  const get = <T extends Toy>(type: new (...args: never[]) => T) =>
    [...Query.childrenByType(type, scene)].sort(
      (a, b) => a.reach.x - b.reach.x
    );
  const press = ({ reach }: Toy) => {
    const middle = new Vector(
      reach.x + reach.width / 2,
      reach.y + reach.height / 2
    );
    const at = toPage(game, middle);
    for (const type of ['mousedown', 'mouseup']) {
      game.canvas.dispatchEvent(
        new MouseEvent(type, {
          clientX: at.x,
          clientY: at.y,
          bubbles: true,
        })
      );
    }
    game.step();
  };
  return { game, scene, pilot, get, press };
}

/** The other way round than what the mouse needs. It is a straight line. */
function toPage({ renderer }: Game, point: Vector): Vector {
  const start = renderer.globalToLocalPoint(new Vector(0, 0));
  const end = renderer.globalToLocalPoint(new Vector(100, 100));
  return new Vector(
    ((point.x - start.x) * 100) / (end.x - start.x),
    ((point.y - start.y) * 100) / (end.y - start.y)
  );
}

/** Pictures of an area after so many frames, next to each other */
function film(
  game: Game,
  [x, y, width, height]: number[],
  frames: number[]
): OffscreenCanvas {
  const [w, h] = [width * TILE, height * TILE];
  game.renderer.setViewport(new Vector(w, h), new Vector(x * TILE, y * TILE));
  const strip = new OffscreenCanvas((w + 4) * frames.length - 4, h);
  const context = strip.getContext('2d')!;
  let now = 0;
  frames.forEach((frame, i) => {
    game.step(frame - now);
    now = frame;
    context.drawImage(game.canvas, i * (w + 4), 0, w, h);
  });
  return strip;
}

describe('What there is to play with', () => {
  it.each([
    ['html', 1, 'computer', { chests: 1, flags: 0, cannons: 0 }],
    ['html', 11, 'computer', { chests: 1, flags: 0, cannons: 0 }],
    ['html', 31, 'computer', { chests: 0, flags: 1, cannons: 1 }],
    ['html', 31, 'upright', { chests: 0, flags: 1, cannons: 1 }],
    ['css', 11, 'computer', { chests: 0, flags: 1, cannons: 1 }],
    ['css', 31, 'computer', { chests: 0, flags: 0, cannons: 2 }],
    ['css', 31, 'upright', { chests: 0, flags: 0, cannons: 1 }],
    ['css', 41, 'computer', { chests: 2, flags: 0, cannons: 0 }],
    ['css', 41, 'upright', { chests: 2, flags: 0, cannons: 0 }],
  ] as const)('in %s level %i on a %s', (mode, level, screen, expected) => {
    const { get } = play(mode, level, { screen });
    expect({
      chests: get(ToyChest).length,
      flags: get(ToyFlag).length,
      cannons: get(ToyCannon).length,
    }).toEqual(expected);
  });

  it('is nothing in minimal mode', () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    for (const mode of ['html', 'css'] as const) {
      expect(play(mode, 31).get(Toy)).toHaveLength(0);
    }
  });

  it('is only what is on the screen after it was turned', () => {
    const { scene, get } = play('css', 31);
    expect(scene['toys']).toEqual(get(Toy));
    useScreen('upright');
    scene.adaptToScreen();
    expect(scene['toys']).toHaveLength(1);
    expect(scene['toys']).toEqual(get(Toy));
  });
});

describe('The chest', () => {
  it('opens and closes when it is pressed', () => {
    const { get, press, game } = play('html', 1);
    const [chest] = get(ToyChest);
    expect(chest.isOpen).toBe(false);
    press(chest);
    expect(chest.isOpen).toBe(true);
    game.step(60);
    press(chest);
    expect(chest.isOpen).toBe(false);
  });

  it('lets a coin jump, which falls back into it', async () => {
    const { get, game } = play('html', 1, { draw: true });
    const [chest] = get(ToyChest);
    chest.play();
    await expectGolden(
      film(game, [21, 13.5, 2.2, 2.7], [0, 12, 18, 26, 36, 46, 60]),
      'game/toy-chest'
    );
    expect(chest['coin'].isVisible).toBe(false);
  });

  it('only sparkles while it is open', () => {
    const { get } = play('css', 41);
    const [chest] = get(ToyChest);
    expect(chest.isOpen).toBe(true);
    expect(chest['sparkle']!.isVisible).toBe(true);
    chest.play();
    expect(chest['sparkle']!.isVisible).toBe(false);
    chest.play();
    expect(chest['sparkle']!.isVisible).toBe(true);
  });

  it('keeps its coin when it is closed again right away', () => {
    const { get, game } = play('css', 41);
    const [chest] = get(ToyChest);
    chest.play();
    expect(chest.isOpen).toBe(false);
    chest.play();
    game.step(25);
    expect(chest['coin'].isVisible).toBe(true);
    chest.play();
    expect(chest['coin'].isVisible).toBe(false);
    game.step(60);
    expect(chest['coin'].isVisible).toBe(false);
  });
});

describe('The flag', () => {
  it('goes down into the crow’s nest, and up again', async () => {
    const { get, game } = play('css', 11, { draw: true });
    const [flag] = get(ToyFlag);
    flag.play();
    const area = [20.6, 7.8, 2.3, 4];
    await expectGolden(
      film(game, area, [0, 10, 20, 30, 45, 80]),
      'game/toy-flag-down'
    );
    flag.play();
    await expectGolden(film(game, area, [0, 20, 45]), 'game/toy-flag-up');
  });

  it('can turn back on the way', () => {
    const { get, game } = play('css', 11);
    const [flag] = get(ToyFlag);
    flag.play();
    game.step(20);
    const halfway = flag['raised'];
    expect(halfway).toBeGreaterThan(0.3);
    expect(halfway).toBeLessThan(0.7);
    flag.play();
    game.step(5);
    expect(flag['raised']).toBeGreaterThan(halfway);
    game.step(60);
    expect(flag['raised']).toBe(1);
  });
});

describe('The cannon', () => {
  const SHOTS = [
    ['deck', 'css', 11, 'computer', 0, [18, 7.5, 12, 9], [0, 20, 35, 60, 90]],
    [
      'lookout',
      'html',
      31,
      'computer',
      0,
      [-1, 5, 20, 7],
      [0, 21, 50, 90, 120],
    ],
    [
      'gun-deck',
      'css',
      31,
      'computer',
      0,
      [-3, 14, 8, 4],
      [0, 20, 26, 35, 48, 56],
    ],
    ['blank', 'css', 31, 'computer', 1, [5, 14, 4.5, 2.2], [0, 12, 20, 30, 50]],
    [
      'gun-deck-upright',
      'css',
      31,
      'upright',
      0,
      [12.6, 13, 4, 3.3],
      [0, 19, 22, 26, 34, 44, 60],
    ],
  ] as const;

  it.each(SHOTS)(
    'fires (%s)',
    async (name, mode, level, screen, index, area, frames) => {
      const { get, game } = play(mode, level, { screen, draw: true });
      const cannon = get(ToyCannon)[index];
      cannon.play();
      await expectGolden(
        film(game, [...area], [...frames]),
        `game/toy-cannon-${name}`
      );
    }
  );

  it.each(SHOTS)(
    'can fire again after a while (%s)',
    (_, mode, level, screen, index) => {
      const { get, game } = play(mode, level, { screen });
      const cannon = get(ToyCannon)[index];
      for (let i = 0; i < 2; i += 1) {
        expect(cannon.isLoaded).toBe(true);
        cannon.play();
        game.step(10);
        const { cannon: picture } = cannon as unknown as { cannon: object };
        cannon.play();
        expect(cannon['cannon']).toBe(picture);
        expect(cannon.isLoaded).toBe(false);
        game.step(250);
        // Nothing is left over
        expect(cannon.children).toHaveLength(2);
        expect(cannon['ball'].isVisible).toBe(false);
      }
    }
  );
});

describe('Playing with it', () => {
  it('works with the key for tags, for who stands next to it', () => {
    const { pilot, game, get } = play('css', 11);
    game.tap('Shift');
    const [cannon] = get(ToyCannon);
    const [flag] = get(ToyFlag);
    pilot.climbTo(-1);
    pilot.walkTo(18);
    game.tap(' ');
    expect(cannon.isLoaded).toBe(true);

    pilot.walkTo(cannon.reach.x + 12);
    game.tap(' ');
    expect(cannon.isLoaded).toBe(false);
    expect(flag['isUp']).toBe(true);

    pilot.walkTo(22 * TILE);
    game.tap(' ');
    expect(flag['isUp']).toBe(false);
  });

  it('never comes before tags', () => {
    const { pilot, game, get, scene } = play('css', 41);
    const [chest] = get(ToyChest);
    const middle = chest.reach.x + chest.reach.width / 2;
    pilot.climbTo(-1);
    pilot.walkTo(middle);
    const [tag] = Query.childrenByType(Tag, scene).filter(
      ({ tagType }) => tagType === 'html'
    );
    const { position, dimensions } = pilot.player.collider;
    tag.position = new Vector(
      middle - tag.width / 2,
      position.y + dimensions.y - tag.height - 1
    );
    game.step(5);
    // Picks it up and lets it go
    game.tap(' ');
    expect(pilot.grabbed).toBe(tag);
    game.tap(' ');
    expect(pilot.grabbed).toBeUndefined();
    expect(chest.isOpen).toBe(true);
  });

  it('is announced once, by the character', () => {
    const { pilot, game, get } = play('css', 41);
    const [chest] = get(ToyChest);
    const middle = chest.reach.x + chest.reach.width / 2;
    pilot.climbTo(-1);
    const announce = vi.spyOn(pilot.player, 'showExclamation');
    pilot.walkTo(middle + 80);
    expect(announce).not.toHaveBeenCalled();
    pilot.walkTo(middle);
    game.step(30);
    expect(announce).toHaveBeenCalledTimes(1);
    pilot.walkTo(middle + 80);
    pilot.walkTo(middle);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('is not possible in a menu or after winning', () => {
    const { scene, get, press } = play('html', 1);
    const [chest] = get(ToyChest);
    scene['setPaused'](true);
    press(chest);
    expect(chest.isOpen).toBe(false);
    scene['setPaused'](false);
    scene['hasWon'] = true;
    press(chest);
    expect(chest.isOpen).toBe(false);
    scene['hasWon'] = false;
    press(chest);
    expect(chest.isOpen).toBe(true);
  });

  it('changes nothing for the tags', () => {
    const { scene, game, get } = play('css', 11);
    const read = () => scene['winChecker']!.getCurrentHtml();
    const places = () =>
      Query.childrenByType(Tag, scene).map(({ position: { x, y } }) => [x, y]);
    const before = [read(), places()];
    get(Toy).forEach(toy => toy.play());
    game.step(200);
    expect([read(), places()]).toEqual(before);
  });
});
