import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Scene, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import {
  Character,
  getTagSize,
  Platform,
  SpriteButton,
  Tag,
} from '@game/entities';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene, LEVELS } from '@game/scenes';
import { type Rect, type ScreenKind } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import { Sign, StepTrail } from '@gui';
import { LevelBuilder } from '@src/game/scenes/level/LevelBuilder';
import type { LevelData } from '@src/game/scenes/level/LevelData';
import {
  createBeach,
  createCave,
  createChamber,
  createDeck,
  createGunDeck,
  createHold,
  createJetty,
  createLookout,
  createPlace,
  createPlainRoom,
  createSandbanks,
  createTemple,
  type LevelPlace,
} from '@src/game/scenes/level/places';
import { onTopOf } from '@src/game/scenes/level/places/parts';
import PlayerSwitchButton from '@src/game/scenes/level/PlayerSwitchButton';
import SolutionBoard from '@src/game/scenes/level/SolutionBoard';
import { WinConditionChecker } from '@src/game/scenes/level/WinConditionChecker';
import { Autopilot } from '@tests/helpers/autopilot';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { seedRandom } from '@tests/helpers/random';
import { expectTabsBelowBoard } from '@tests/helpers/tabs';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const KINDS: ScreenKind[] = ['computer', 'sideways', 'upright'];
const LEVELS_OF = {
  html: LEVELS.htmlLevels as LevelData[],
  css: LEVELS.cssLevels as LevelData[],
};
interface PlaceInfo {
  name: string;
  create: () => LevelPlace;
  mode: GameMode;
  first: number;
  /** What one can walk on, from left to right, in tiles */
  html: [left: number, right: number];
  css?: [left: number, right: number];
}
/** The new places, with the levels in them */
const PLACES = (
  [
    { name: 'jetty', create: createJetty, first: 1, html: [4, 15] },
    { name: 'beach', create: createBeach, first: 11, html: [11, 22] },
    { name: 'cave', create: createCave, first: 21, html: [3, 14] },
    { name: 'lookout', create: createLookout, first: 31, html: [3, 14.25] },
    { name: 'temple', create: createTemple, first: 41, html: [3, 13] },
    {
      name: 'sandbanks',
      create: createSandbanks,
      first: 1,
      html: [3, 11],
      css: [14, 22],
    },
    {
      name: 'deck',
      create: createDeck,
      first: 11,
      html: [3, 12],
      css: [13, 22],
    },
    {
      name: 'hold',
      create: createHold,
      first: 21,
      html: [3, 15],
      css: [3, 15],
    },
    {
      name: 'gun-deck',
      create: createGunDeck,
      first: 31,
      html: [13, 25],
      css: [13, 25],
    },
    {
      name: 'chamber',
      create: createChamber,
      first: 41,
      html: [3, 14],
      css: [15, 26],
    },
  ] as Omit<PlaceInfo, 'mode'>[]
).map(place => {
  const mode: GameMode = place.css ? 'css' : 'html';
  const levels = LEVELS_OF[mode].slice(place.first - 1, place.first + 9);
  return { ...place, mode, levels };
});
/** Who plays there: one character, or one on each side */
const typesOf = ({ mode }: { mode: GameMode }): GameMode[] =>
  mode === 'css' ? ['html', 'css'] : ['html'];
/** The next to last level, so that the trail is nearly full */
const shown = ({ first }: { first: number }) => first + 8;
const EVERYWHERE = PLACES.flatMap(place =>
  KINDS.map(kind => ({ ...place, kind }))
);
const noop = () => undefined;
const CHARACTER_HEIGHT = 28;
/** All platforms, from the top left one to the lower right one */
const inOrder = (place: LevelPlace, type: GameMode = 'html') =>
  [...place[type]!.platforms].sort((a, b) => a.y - b.y || a.x - b.x);
/** The ground is one row below the lowest platform */
const groundOf = (place: LevelPlace, type: GameMode = 'html') =>
  (place[type]!.platforms[0].y + 1) * 32;
const countRows = (place: LevelPlace) =>
  new Set(place.html.platforms.map(({ y }) => y)).size;

function useScreen(kind: ScreenKind) {
  GlobalContext.set('deviceInfo', { isMobile: kind !== 'computer' });
  const [width, height] = kind === 'upright' ? [390, 844] : [844, 390];
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(height);
}

beforeEach(async () => {
  localStorage.clear();
  DeviceSettings['instance'] = undefined;
  LevelProgressionManager['instance'] = undefined as never;
  await loadGameAssets();
  seedRandom(7);
});
afterEach(() => useScreen('computer'));

/** Shows only what matters of the scene, like the app does on a screen */
function play(level = 9, draw = false, mode: GameMode = 'html') {
  const game = draw ? new Game() : new Game().withoutDrawing();
  const scene = game.load(
    new GameLevelScene(mode, level, {
      onNext: noop,
      onMap: noop,
      onPlayStyleChange: noop,
    }),
    true
  );
  const look = () => {
    const { x, y, width, height } = scene.focus;
    game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
  };
  look();
  game.step(60);
  return { game, scene, look, pilot: new Autopilot(game, scene) };
}

const rectOf = ({ position, width, height, globalScale }: Node2D): Rect => ({
  x: position.x,
  y: position.y,
  width: width * globalScale,
  height: height * globalScale,
});
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;
const inside = (a: Rect, b: Rect) =>
  a.x >= b.x - 0.01 &&
  a.y >= b.y - 0.01 &&
  a.x + a.width <= b.x + b.width + 0.01 &&
  a.y + a.height <= b.y + b.height + 0.01;

describe('The place of a level', () => {
  it('is a new one every ten levels, but only in story mode', () => {
    const platformsOf = (...options: Parameters<typeof createPlace>) =>
      createPlace(...options).html.platforms;
    for (const mode of ['html', 'css'] as const) {
      const plain = createPlainRoom(mode).html.platforms;
      for (let level = 1; level <= 50; level += 1) {
        const place = PLACES.find(
          ({ first, ...other }) =>
            other.mode === mode && level >= first && level < first + 10
        );
        const { platforms } = place!.create().html;
        expect(platformsOf(mode, level, 'story')).toEqual(platforms);
        expect(platformsOf(mode, level, 'minimal')).toEqual(plain);
      }
    }
    expect(PLACES).toHaveLength(10);
  });

  it('follows the setting', () => {
    const countPlatforms = () =>
      Query.childrenByType(Platform, new GameLevelScene('html', 1)).length;
    expect(countPlatforms()).toBe(3 + 1); // And the jetty itself
    DeviceSettings.getInstance().playStyle = 'minimal';
    expect(countPlatforms()).toBe(6);
  });
});

const ON_DEVICES = PLACES.flatMap(place =>
  (['computer', 'phone'] as const).map(device => ({ ...place, device }))
);
describe.each(ON_DEVICES)('The $name (on a $device)', place => {
  const { create, first, levels, mode, device } = place;
  const types = typesOf(place);
  // Tags are bigger there
  beforeEach(() => useScreen(device === 'phone' ? 'sideways' : 'computer'));

  it('has room for every solution', () => {
    for (const type of types) {
      const platforms = inOrder(create(), type);
      for (const level of levels) {
        let [at, used] = [0, 0];
        for (const text of level[type]!.tags) {
          const { width } = getTagSize(text);
          if (used + width > platforms[at].width * 32) {
            at += 1;
            used = 0;
          }
          expect(at, `level ${level.id}`).toBeLessThan(platforms.length);
          // Nobody puts them exactly where they should be
          used += width + 20;
        }
      }
    }
  });

  it('starts every level with all tags on the platforms, unsolved', () => {
    for (const level of levels) {
      for (let seed = 1; seed <= 20; seed += 1) {
        seedRandom(level.id * 100 + seed);
        const scene = new Scene();
        const place = create();
        new LevelBuilder(scene, level, mode, place).build();
        const checker = new WinConditionChecker(scene, level, mode);
        expect(checker.isCorrect(), `level ${level.id}`).toBe(false);
        for (const tag of Query.childrenByType(Tag, scene)) {
          const { position, width, height, tagType } = tag;
          const under = place[tagType]!.platforms.find(
            platform =>
              platform.y * 32 - 4 === position.y + height &&
              platform.x * 32 <= position.x &&
              (platform.x + platform.width) * 32 + 1 >= position.x + width
          );
          expect(under, `level ${level.id}`).toBeDefined();
        }
      }
    }
  });

  it('can be won with the keyboard', () => {
    const { scene, pilot, game } = play(first, false, mode);
    const highest = countRows(create()) - 1;
    for (const type of types) {
      expect(pilot.won).toBe(false);
      if (type === 'css') game.tap('Shift');
      const { tags } = levels[0][type]!;
      if (tags.length > highest + 2) {
        pilot.solveInLines(tags, type);
        continue;
      }
      const [top] = inOrder(create(), type);
      // One tag on each row, from the top one down to the lowest or the ground
      const rows = tags.map((_, i) => highest - i);
      pilot.solve(tags, type, rows, (top.x + top.width / 2) * 32);
    }
    expect(pilot.won).toBe(true);
    expect(scene['winChecker']!.isCorrect()).toBe(true);
    // Many tags to carry, and other tests run at the same time
  }, 60_000);

  it('lets nobody and nothing out', () => {
    const { game, pilot } = play(first, false, mode);
    const highest = countRows(create()) - 1;
    for (const type of types) {
      if (type === 'css') game.tap('Shift');
      const ground = groundOf(create(), type);
      const [left, right] = place[type]!;
      for (const key of ['ArrowLeft', 'ArrowRight']) {
        for (const row of [-1, highest]) {
          pilot.climbTo(row);
          game.press(key);
          game.step(240);
          game.release(key);
          game.step(60);
          const { position, dimensions } = pilot.player.collider;
          expect(position.x).toBeGreaterThanOrEqual(left * 32);
          expect(position.x + dimensions.x).toBeLessThanOrEqual(right * 32);
          expect(position.y + dimensions.y).toBeLessThanOrEqual(ground);
        }
      }
      pilot.climbTo(-1);
      game.press('ArrowDown');
      game.step(60);
      game.release('ArrowDown');
      const { position, dimensions } = pilot.player.collider;
      expect(position.y + dimensions.y).toBe(ground);
    }
  });
});

describe('The levels with the least room for the bigger tags of a phone', () => {
  it.each([
    ['css', 20, 'story'],
    ['css', 49, 'story'],
    ['html', 50, 'story'],
    ['css', 49, 'minimal'],
  ] as const)(
    '%s %i can be won in %s mode',
    (mode, level, playStyle) => {
      useScreen('sideways');
      DeviceSettings.getInstance().playStyle = playStyle;
      const { game, pilot } = play(level, false, mode);
      const { html, css } = LEVELS_OF[mode][level - 1];
      pilot.solveInLines(html.tags, 'html');
      if (css) {
        expect(pilot.won).toBe(false);
        game.tap('Shift');
        pilot.solveInLines(css.tags, 'css');
      }
      expect(pilot.won).toBe(true);
    },
    90_000
  ); // Many tags to carry
});

describe.each(EVERYWHERE)('The $name ($kind)', place => {
  const { name, kind, create, first, mode } = place;
  beforeEach(() => useScreen(kind));

  it('has nothing that covers anything else', () => {
    const { scene } = play(first + 9, false, mode);
    const { focus } = scene;
    const find = <T extends Node2D>(type: new (...args: never[]) => T) =>
      Query.childrenByType(type as never, scene) as T[];
    const isSwitch = (button: Node2D) => button instanceof PlayerSwitchButton;
    const controls = [
      ...find(SpriteButton).filter(button => !isSwitch(button)),
      ...find(Sign),
    ].map(rectOf);
    // Its picture has an empty edge, and the guide can stand on it
    const board = rectOf(find(SolutionBoard)[0]);
    board.height -= onTopOf(board) - board.y;
    board.y = onTopOf(board);
    controls.push(board);
    // One can ask the guide
    expect(controls).toHaveLength(6);
    // The prize at the end of the trail has a lot of air around it
    const trail = rectOf(find(StepTrail)[0]);
    const line = { ...trail, y: trail.y + trail.height / 2 - 4, height: 8 };
    const balloon = scene['place'].arrangements[kind].guide?.balloon;
    const everything = [...controls, line, ...(balloon ? [balloon] : [])];
    // On phones one can press his balloon as well, which is as good
    const areHis = (a: Rect, b: Rect) =>
      b === balloon && a.width === 44 && a.height === 44;
    // What tags and characters can be on, and with CSS what one can press
    const { sides, ...built } = create();
    const { cssShift = new Vector() } = built.arrangements[kind];
    const taken = typesOf(place).flatMap(type => {
      const [left, right] = place[type]!;
      const shift = type === 'css' ? cssShift : new Vector();
      const ground = {
        x: left,
        y: groundOf(built, type) / 32,
        width: right - left,
      };
      return [...built[type]!.platforms, ground].map(({ x, y, width }) => ({
        x: x * 32 + shift.x,
        y: y * 32 - CHARACTER_HEIGHT + shift.y,
        width: width * 32,
        height: CHARACTER_HEIGHT,
      }));
    });
    for (const { size, html, css } of sides ?? []) {
      const { width, height } = size;
      taken.push(
        ...[html, css.add(cssShift)].map(({ x, y }) => ({
          x,
          y,
          width,
          height,
        }))
      );
    }
    everything.forEach((rect, i) => {
      expect(inside(rect, focus), `${i}`).toBe(true);
      everything
        .slice(i + 1)
        .filter(other => !areHis(rect, other))
        .forEach((other, j) =>
          expect(overlap(rect, other), `${i} and ${i + 1 + j}`).toBe(false)
        );
      taken.forEach((other, j) =>
        expect(overlap(rect, other), `${i} and place ${j}`).toBe(false)
      );
    });
  });

  it('has the tabs right below the solution board', () => {
    const { scene } = play(first + 9, false, mode);
    expectTabsBelowBoard(scene);
  });

  it('has menus that fit', () => {
    for (const open of ['pause', 'settings', 'win']) {
      const { scene } = play(first + 9, false, mode);
      const ui = scene['uiManager']!;
      // With all there can be in the settings
      ui.hasLightSetting = true;
      const before = Query.childrenByType(SpriteButton, scene);
      if (open === 'win') {
        ui.showWinMenu();
      } else {
        ui.showPauseMenu();
        if (open === 'settings') ui['openSettings']();
      }
      const [menu] = (ui['winMenu'] ?? ui['pauseMenu'])!.children as Node2D[];
      expect(inside(rectOf(menu), scene.focus), open).toBe(true);
      const buttons = Query.childrenByType(SpriteButton, scene).filter(
        button => !before.includes(button)
      );
      expect(buttons.length).toBeGreaterThan(0);
      for (const button of buttons) {
        expect(button.globalScale).toBeGreaterThan(1.1);
      }
    }
  });

  it('is drawn as designed', async () => {
    const { canvas } = play(shown(place), true, mode).game;
    await expectGolden(canvas, `game/level-${name}-${kind}`);
  });
});

describe.each(PLACES)('Turning a phone ($name)', place => {
  const summary = (scene: GameLevelScene) => {
    const nodes = [SpriteButton, Sign, SolutionBoard, StepTrail].flatMap(
      type => Query.childrenByType(type as never, scene) as Node2D[]
    );
    return nodes.map(rectOf);
  };

  it('moves the board and the controls, but no tag on its platform', () => {
    useScreen('upright');
    const { scene, game, look, pilot } = play(shown(place), false, place.mode);
    const upright = summary(scene);
    // Where they would be if their side was never moved
    const tags = () =>
      Query.childrenByType(Tag, scene).map(({ position, tagType }) => {
        const { cssShift } = place.create().arrangements[scene['kind']];
        return tagType === 'css' && cssShift
          ? position.sub(cssShift)
          : position;
      });
    const [before, player] = [tags(), pilot.player.position];
    useScreen('sideways');
    scene.adaptToScreen();
    look();
    game.step();
    expect(scene.focus.width).toBeGreaterThan(scene.focus.height);
    expect(summary(scene)).toEqual(
      summary(play(shown(place), false, place.mode).scene)
    );
    expect(tags()).toEqual(before);
    expect(pilot.player.position).toEqual(player);
    useScreen('upright');
    scene.adaptToScreen();
    expect(summary(scene)).toEqual(upright);
  });

  it('keeps an open menu open, and the trail as long as it was', () => {
    useScreen('sideways');
    const { scene } = play(shown(place), false, place.mode);
    scene['uiManager']!.showWinMenu();
    useScreen('upright');
    scene.adaptToScreen();
    const [menu] = scene['uiManager']!['winMenu']!.children as Node2D[];
    expect(inside(rectOf(menu), scene.focus)).toBe(true);
    const { trail: line, controlScale } = place.create().arrangements.upright;
    const width = Math.floor(line.width / controlScale);
    const [trail] = Query.childrenByType(StepTrail, scene).filter(
      other => other.width === width && other.globalScale === controlScale
    );
    expect(trail).toMatchObject({ done: 9, here: undefined });
  });
});

describe.each([
  { name: 'cave', create: createCave },
  { name: 'lookout', create: createLookout },
  { name: 'temple', create: createTemple },
  { name: 'hold', create: createHold },
  { name: 'gun-deck', create: createGunDeck },
  { name: 'chamber', create: createChamber },
])('The scenery of the $name', ({ create }) => {
  it('is another one on an upright phone, and is made only once', () => {
    useScreen('sideways');
    const scene = new Scene();
    const place = create();
    place.build(scene);
    const scenery = scene.children[0];
    const [wide, ...others] = scenery.children;
    expect(others).toEqual([]);
    place.adapt!('upright');
    const [upright] = scenery.children;
    expect(scenery.children).toHaveLength(1);
    expect(upright).not.toBe(wide);
    place.adapt!('computer');
    expect(scenery.children[0]).toBe(wide);
    place.adapt!('upright');
    expect(scenery.children[0]).toBe(upright);
  });
});

describe.each(PLACES.filter(({ mode }) => mode === 'css'))(
  'The two sides of the $name',
  ({ create, first }) => {
    it('switch to the other character when one presses them', () => {
      const { scene, pilot } = play(first, false, 'css');
      const sides = create().sides!;
      const areas = Query.childrenByType(PlayerSwitchButton, scene);
      const [one, two] = [scene['player1'], scene['player2']];
      expect(areas.map(({ size }) => size)).toEqual(
        sides.map(({ size }) => size)
      );
      for (const area of areas) {
        for (const [player, side] of [
          [one, 'css'],
          [two, 'html'],
        ] as const) {
          expect(pilot.player).toBe(player);
          expect(areas.map(({ position }) => position)).toEqual(
            sides.map(part => part[side])
          );
          area.getButtonElement().click();
        }
      }
      expect(pilot.player).toBe(one);
    });

    it('are not shaded any more after a tap', () => {
      const { scene } = play(first, false, 'css');
      const [area] = Query.childrenByType(PlayerSwitchButton, scene);
      const shade = area['hoverBackground']!;
      const button = area.getButtonElement();
      // A tap is also a mouse that comes, but it never leaves
      button.dispatchEvent(new MouseEvent('mouseenter'));
      expect(shade.isVisible).toBe(true);
      button.focus();
      button.click();
      expect(shade.isVisible).toBe(false);
    });
  }
);

describe.each([
  { name: 'hold', ceiling: 4, kind: 'computer' },
  { name: 'gun-deck', ceiling: 4, kind: 'computer' },
  // The board is up there. Nothing stops one, but nobody gets that high.
  { name: 'chamber', ceiling: 5, kind: 'upright' },
] as const)(
  'The two floors of the $name ($kind)',
  ({ name, ceiling, kind }) => {
    beforeEach(() => useScreen(kind));

    const { create, first, html } = PLACES.find(place => place.name === name)!;
    const [left, right] = html;

    it.each(['html', 'css'] as const)(
      'nobody with a tag gets through from the %s one',
      type => {
        const place = create();
        const highest = countRows(place) - 1;
        const shift = place.arrangements[kind].cssShift?.y ?? 0;
        const upper = groundOf(place);
        const lower = groundOf(place, 'css') + shift;
        // Between the ceiling and the floor of each, in pixels
        const FLOORS = {
          html: [ceiling * 32, upper],
          css: [upper + 11, lower],
        };
        const { game, scene, pilot } = play(first + 9, false, 'css');
        if (type === 'css') game.tap('Shift');
        const [top, bottom] = FLOORS[type];
        const tags = Query.childrenByType(Tag, scene);
        const check = (when: string) => {
          const { position, dimensions } = pilot.player.collider;
          // Not exactly, because numbers are rounded
          expect(position.y, when).toBeGreaterThan(top - 0.01);
          expect(position.y + dimensions.y, when).toBeLessThan(bottom + 0.01);
          for (const { tagType, position, width, height } of tags) {
            const [ceiling, floor] = FLOORS[tagType];
            expect(position.y, when).toBeGreaterThan(ceiling - 0.01);
            expect(position.y + height, when).toBeLessThan(floor + 0.01);
            expect(position.x + width / 2, when).toBeGreaterThan(left * 32);
            expect(position.x + width / 2, when).toBeLessThan(right * 32);
          }
        };
        const mine = tags.filter(({ tagType }) => tagType === type);
        for (const [i, tag] of mine.slice(0, 4).entries()) {
          // All on one pile, once under the ceiling and once on the floor
          const row = i < 2 ? highest : -1;
          pilot.carry(tag, row, (left + 6) * 32);
          game.tap(' ');
          for (const key of ['ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowLeft']) {
            game.press(key);
            for (let frame = 0; frame < 40; frame += 1) {
              game.step();
              check(`${key} with ${tag.text} (${i}), frame ${frame}`);
            }
            game.release(key);
          }
          if (pilot.grabbed) game.tap(' ');
          game.step(40);
          check(`after ${tag.text}`);
        }
      }
    );
  }
);

describe('The side of the CSS in the chamber', () => {
  const { create, levels, first } = PLACES.find(
    ({ name }) => name === 'chamber'
  )!;
  /** How far it is moved on upright phones */
  const { x, y } = new Vector(-12 * 32, 10 * 32);
  const feetOf = ({ collider: { position, dimensions } }: Character) =>
    position.y + dimensions.y;

  it('can be won on an upright phone', () => {
    useScreen('upright');
    const { game, pilot } = play(first, false, 'css');
    pilot.solveInLines(levels[0].html.tags, 'html');
    expect(pilot.won).toBe(false);
    game.tap('Shift');
    pilot.solveInLines(levels[0].css!.tags, 'css');
    expect(pilot.won).toBe(true);
  });

  it('goes with everything in it when the phone is turned', () => {
    useScreen('upright');
    const { game, scene, pilot, look } = play(first, false, 'css');
    const turn = (kind: ScreenKind) => {
      useScreen(kind);
      scene.adaptToScreen();
      look();
    };
    game.tap('Shift');
    const [any] = Query.childrenByType(Tag, scene).filter(
      ({ tagType }) => tagType === 'css'
    );
    const { player } = pilot;
    pilot.carry(any, 1, 10 * 32);
    game.tap(' ');
    // The same one, or another one beside it
    const tag = pilot.grabbed!;
    expect(tag.tagType).toBe('css');
    // On the second row, with a tag
    expect(feetOf(player)).toBeCloseTo(14 * 32 + y);
    const [before, tagBefore] = [player.position, tag.position];
    const ghostBefore = player.ghost.position;
    turn('sideways');
    expect(player.position).toEqual(before.sub(new Vector(x, y)));
    expect(player.ghost.position).toEqual(ghostBefore.sub(new Vector(x, y)));
    expect(tag.position).toEqual(tagBefore.sub(new Vector(x, y)));
    game.step(60);
    expect(feetOf(player)).toBeCloseTo(14 * 32);
    // In the middle of a jump
    game.press('ArrowUp');
    game.step(8);
    game.release('ArrowUp');
    expect(feetOf(player)).toBeLessThan(14 * 32 - 5);
    turn('upright');
    game.step(90);
    const row = (16 * 32 + y - feetOf(player)) / 32;
    expect(row).toBeCloseTo(Math.round(row));
    expect(row).toBeGreaterThanOrEqual(2);
    game.press('ArrowLeft');
    game.step(300);
    game.release('ArrowLeft');
    expect(player.collider.position.x).toBeGreaterThanOrEqual(3 * 32);
    expect(feetOf(player)).toBeLessThanOrEqual(26 * 32);
  });

  it('keeps the press areas on the right side', () => {
    useScreen('sideways');
    const { scene } = play(first, false, 'css');
    const areas = Query.childrenByType(PlayerSwitchButton, scene);
    const positions = () => areas.map(({ position }) => position);
    const sides = create().sides!;
    const css = sides.map(part => part.css);
    expect(positions()).toEqual(css);
    useScreen('upright');
    scene.adaptToScreen();
    expect(positions()).toEqual(css.map(at => at.add(new Vector(x, y))));
    areas[0].getButtonElement().click();
    expect(positions()).toEqual(sides.map(part => part.html));
    useScreen('sideways');
    scene.adaptToScreen();
    expect(positions()).toEqual(sides.map(part => part.html));
  });
});

describe('A menu over the jetty', () => {
  it('is drawn as designed', async () => {
    const { game, scene } = play(9, true);
    game.tap('Escape');
    await expectGolden(game.canvas, 'game/level-jetty-pause');
    game.tap('Escape');
    scene['uiManager']!.showWinMenu();
    game.step();
    await expectGolden(game.canvas, 'game/level-jetty-win');
  });
});
