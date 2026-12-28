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
  ToyDoor,
  ToyFlag,
  ToyHelm,
  ToyShell,
} from '@src/game/scenes/level/places/toys';
import {
  ToyEagle,
  ToyFace,
  ToyTube,
} from '@src/game/scenes/level/places/totems';
import { Passing } from '@src/game/scenes/level/places/life';
import { Autopilot } from '@tests/helpers/autopilot';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const TILE = 32;
const TYPES = {
  ToyCannon,
  ToyChest,
  ToyDoor,
  ToyFlag,
  ToyHelm,
  ToyShell,
  ToyEagle,
  ToyFace,
  ToyTube,
};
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
  const get = <T extends Toy>(type: new (...args: never[]) => T): T[] =>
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
    ['html', 1, 'computer', ['ToyChest']],
    ['html', 11, 'computer', ['ToyChest', 'ToyShell']],
    ['html', 21, 'computer', ['ToyShell']],
    ['html', 21, 'upright', ['ToyShell']],
    ['html', 31, 'computer', ['ToyCannon', 'ToyFlag']],
    ['html', 31, 'upright', ['ToyCannon', 'ToyFlag']],
    ['html', 41, 'computer', ['ToyEagle', 'ToyFace']],
    ['html', 41, 'sideways', ['ToyEagle', 'ToyFace']],
    ['html', 41, 'upright', ['ToyFace', 'ToyTube']],
    ['css', 1, 'computer', ['ToyShell', 'ToyShell']],
    ['css', 1, 'upright', ['ToyShell', 'ToyShell']],
    ['css', 11, 'computer', ['ToyCannon', 'ToyFlag', 'ToyHelm']],
    ['css', 21, 'computer', ['ToyDoor', 'ToyDoor']],
    ['css', 21, 'upright', ['ToyDoor', 'ToyDoor']],
    ['css', 31, 'computer', ['ToyCannon', 'ToyCannon']],
    ['css', 31, 'upright', ['ToyCannon']],
    ['css', 41, 'computer', ['ToyChest', 'ToyChest']],
    ['css', 41, 'upright', ['ToyChest', 'ToyChest']],
  ] as const)('in %s level %i on a %s', (mode, level, screen, expected) => {
    const { get } = play(mode, level, { screen });
    const names = Object.entries(TYPES).flatMap(([name, type]) =>
      get<Toy>(type).map(() => name)
    );
    expect(names).toEqual(expected);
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

describe('The shell', () => {
  it('throws its pearl, catches it, and shuts', async () => {
    const { get, game } = play('css', 1, { draw: true });
    const [, shell] = get(ToyShell);
    shell.play();
    await expectGolden(
      film(game, [14.6, 13.6, 2, 2.6], [0, 8, 14, 20, 30, 42, 52, 60, 70, 90]),
      'game/toy-shell'
    );
    expect(shell.isShut).toBe(true);
    expect(shell['pearl'].isVisible).toBe(false);
  });

  it('can do it again only when it is shut, and opens by itself too', () => {
    const { get, game } = play('html', 21);
    const [shell] = get(ToyShell);
    for (let i = 0; i < 2; i += 1) {
      shell.play();
      game.step(10);
      const picture = shell['shell'];
      shell.play();
      expect(shell['shell']).toBe(picture);
      game.step(100);
      expect(shell.isShut).toBe(true);
      expect(shell.children).toHaveLength(2);
    }
    const { currentFrame } = shell['shell'];
    game.step(9 * 60);
    expect(shell['shell'].currentFrame).not.toBe(currentFrame);
  });
});

describe('The helm', () => {
  it('spins, slower and slower, and the ship turns', async () => {
    const { get, game } = play('css', 11, { draw: true });
    const [helm] = get(ToyHelm);
    helm.play();
    await expectGolden(
      film(game, [1.6, 11.6, 4.2, 4.6], [0, 4, 8, 12, 20, 40, 70, 100, 130]),
      'game/toy-helm'
    );
    expect(helm.isTurning).toBe(false);
  });

  it('moves the sea and brings it back', () => {
    const { get, game, scene } = play('css', 11);
    const [helm] = get(ToyHelm);
    const read = () =>
      Query.childrenByType(Passing, scene).map(({ ahead }) => ahead);
    expect(Math.max(...read())).toBe(0);
    helm.play();
    game.step(20);
    const some = Math.max(...read());
    expect(some).toBeGreaterThan(5);
    expect(some).toBeLessThan(90);
    // It can turn back on the way
    helm.play();
    game.step(5);
    expect(Math.max(...read())).toBeLessThan(some);
    game.step(120);
    expect(Math.max(...read())).toBe(0);
    helm.play();
    game.step(120);
    expect(Math.max(...read())).toBe(90);
    expect(helm.isTurning).toBe(false);
    expect(helm.children).toHaveLength(1);
  });
});

describe('The door', () => {
  it('opens, somebody looks out, and it closes', async () => {
    const { get, game } = play('css', 21, { draw: true });
    const [door] = get(ToyDoor);
    const area = [door.reach.x / TILE - 0.6, 9.2, 2.5, 2];
    door.play();
    expect(door.isOpen).toBe(true);
    await expectGolden(
      film(game, area, [0, 10, 20, 40, 60, 120, 220, 285, 330]),
      'game/toy-door-open'
    );
    door.play();
    expect(door.isOpen).toBe(false);
    await expectGolden(
      film(game, area, [0, 10, 20, 40]),
      'game/toy-door-close'
    );
  });

  it('is there for both characters, each on the own floor', () => {
    const { get, game, pilot } = play('css', 21);
    const [upper, lower] = get(ToyDoor).sort((a, b) => a.reach.y - b.reach.y);
    const middle = upper.reach.x + upper.reach.width / 2;
    pilot.climbTo(-1);
    pilot.walkTo(middle);
    game.tap(' ');
    expect([upper.isOpen, lower.isOpen]).toEqual([true, false]);
    game.tap('Shift');
    pilot.climbTo(-1);
    pilot.walkTo(middle);
    game.tap(' ');
    expect([upper.isOpen, lower.isOpen]).toEqual([true, true]);
  });
});

describe('The totem heads', () => {
  it('are calm, and only blink, as long as nobody presses them', async () => {
    const { game, get } = play('html', 41, { screen: 'upright', draw: true });
    const [face] = get(ToyFace);
    await expectGolden(
      film(game, [1.6, 8.8, 1.8, 1.4], [1, 134, 142]),
      'game/toy-face-idle'
    );
    expect(face.isBreathing).toBe(false);
  });

  it('are an eagle that takes off, and lands again', async () => {
    const { game, get } = play('html', 41, { draw: true });
    const [eagle] = get(ToyEagle);
    // It would be behind what the captain says
    game.step(20 * 60);
    eagle.play();
    await expectGolden(
      film(
        game,
        [6.7, 6.6, 2.6, 2.4],
        [1, 6, 16, 23, 40, 66, 90, 110, 126, 140]
      ),
      'game/toy-eagle'
    );
    expect(eagle.isHome).toBe(true);
  });

  it('are a face that breathes fireflies', async () => {
    const { game, get } = play('html', 41, { screen: 'upright', draw: true });
    const [face] = get(ToyFace);
    face.play();
    await expectGolden(
      film(game, [1.8, 7.6, 6, 2.6], [1, 10, 24, 50, 80, 130, 230]),
      'game/toy-face'
    );
    expect(face['breaths']).toHaveLength(0);
  });

  it('are a tube that feeds the face', async () => {
    const { game, get } = play('html', 41, { screen: 'upright', draw: true });
    const [tube] = get(ToyTube);
    tube.play();
    await expectGolden(
      film(
        game,
        [1.8, 8.6, 12.4, 1.6],
        [1, 10, 20, 30, 45, 66, 76, 84, 92, 140]
      ),
      'game/toy-tube'
    );
    expect(tube.isLoaded).toBe(true);
  });

  it('finish what they do before they do it again', () => {
    const { game, get } = play('html', 41);
    const [eagle] = get(ToyEagle);
    const [face] = get(ToyFace);
    for (let i = 0; i < 2; i += 1) {
      expect([eagle.isHome, face.isBreathing]).toEqual([true, false]);
      eagle.play();
      face.play();
      game.step(60);
      const { leftAt } = eagle as unknown as { leftAt: number };
      eagle.play();
      face.play();
      expect(eagle['leftAt']).toBe(leftAt);
      expect(face['breaths']).toHaveLength(i + 1);
      game.step(80);
    }
  });

  it('can do both at once: breathe and eat', () => {
    const { game, get } = play('html', 41, { screen: 'upright' });
    const [face] = get(ToyFace);
    const [tube] = get(ToyTube);
    tube.play();
    game.step(50);
    face.play();
    game.step(50);
    expect(tube.isLoaded).toBe(true);
    expect(face['swallowedAt']).toBeDefined();
    expect(face.isBreathing).toBe(true);
    game.step(260);
    expect(face['breaths']).toHaveLength(0);
    expect(face['look']).toBeUndefined();
  });

  it('can be used from the platforms next to them', () => {
    const { game, get, pilot } = play('html', 41);
    const [eagle] = get(ToyEagle);
    const [face] = get(ToyFace);
    pilot.climbTo(5);
    pilot.walkTo(3.4 * TILE);
    game.tap(' ');
    expect([eagle.isHome, face.isBreathing]).toEqual([true, true]);
    pilot.walkTo(8 * TILE);
    game.tap(' ');
    expect(eagle.isHome).toBe(false);
  });

  it('can be used from there on upright phones too', () => {
    const { game, get, pilot } = play('html', 41, { screen: 'upright' });
    const [tube] = get(ToyTube);
    pilot.climbTo(5);
    pilot.walkTo(12.6 * TILE);
    game.tap(' ');
    expect(tube.isLoaded).toBe(false);
  });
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
