import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Scene, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { Platform, SpriteButton, Tag } from '@game/entities';
import { LevelProgressionManager } from '@game/progression';
import { GameLevelScene, LEVELS } from '@game/scenes';
import { type Rect, type ScreenKind } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import { Sign, StepTrail } from '@gui';
import { LevelBuilder } from '@src/game/scenes/level/LevelBuilder';
import { getTagWidth, type LevelData } from '@src/game/scenes/level/LevelData';
import {
  createBeach,
  createCove,
  createJetty,
  createPlace,
} from '@src/game/scenes/level/places';
import SolutionBoard from '@src/game/scenes/level/SolutionBoard';
import { WinConditionChecker } from '@src/game/scenes/level/WinConditionChecker';
import { Autopilot } from '@tests/helpers/autopilot';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const KINDS: ScreenKind[] = ['computer', 'sideways', 'upright'];
const HTML_LEVELS = LEVELS.htmlLevels as LevelData[];
/** The new places, with the levels in them and what one can walk on */
const PLACES = [
  { name: 'jetty', create: createJetty, first: 1, left: 4, right: 15 },
  { name: 'beach', create: createBeach, first: 11, left: 11, right: 22 },
].map(place => ({
  ...place,
  levels: HTML_LEVELS.slice(place.first - 1, place.first + 9),
}));
/** The next to last level, so that the trail is nearly full */
const shown = ({ first }: { first: number }) => first + 8;
const EVERYWHERE = PLACES.flatMap(place =>
  KINDS.map(kind => ({ ...place, kind }))
);
const noop = () => undefined;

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
function play(level = 9, draw = false) {
  const game = draw ? new Game() : new Game().withoutDrawing();
  const scene = game.load(
    new GameLevelScene('html', level, { onNext: noop, onMap: noop }),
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
  it('is a new one every ten HTML levels, but only in story mode', () => {
    const platformsOf = (...options: Parameters<typeof createPlace>) =>
      createPlace(...options).html.platforms;
    const [jetty, beach, cove, css] = [
      createJetty(),
      createBeach(),
      createCove('html'),
      createCove('css'),
    ].map(({ html }) => html.platforms);
    for (let level = 1; level <= 50; level += 1) {
      const place = level <= 10 ? jetty : level <= 20 ? beach : cove;
      expect(platformsOf('html', level, 'story')).toEqual(place);
      expect(platformsOf('html', level, 'minimal')).toEqual(cove);
      expect(platformsOf('css', level, 'story')).toEqual(css);
      expect(platformsOf('css', level, 'minimal')).toEqual(css);
    }
  });

  it('follows the setting', () => {
    const countPlatforms = () =>
      Query.childrenByType(Platform, new GameLevelScene('html', 1)).length;
    expect(countPlatforms()).toBe(3 + 1); // And the jetty itself
    DeviceSettings.getInstance().playStyle = 'minimal';
    expect(countPlatforms()).toBe(6);
  });
});

describe.each(PLACES)('The $name', ({ create, first, levels, left, right }) => {
  it('has room for every solution', () => {
    const rows = [...create().html.platforms].reverse();
    for (const { id, html } of levels) {
      let [row, used] = [0, 0];
      for (const width of html.tags.map(getTagWidth)) {
        if (used + width > rows[row].width * 32) {
          row += 1;
          used = 0;
        }
        expect(row, `level ${id}`).toBeLessThan(rows.length);
        used += width;
      }
    }
  });

  it('starts every level with all tags on the platforms, unsolved', () => {
    for (const level of levels) {
      for (let seed = 1; seed <= 20; seed += 1) {
        seedRandom(level.id * 100 + seed);
        const scene = new Scene();
        const place = create();
        new LevelBuilder(scene, level, 'html', place).build();
        const checker = new WinConditionChecker(scene, level, 'html');
        expect(checker.isCorrect(), `level ${level.id}`).toBe(false);
        for (const { position, width } of Query.childrenByType(Tag, scene)) {
          const under = place.html.platforms.find(
            ({ y }) => y * 32 - 20 === position.y
          )!;
          expect(position.x).toBeGreaterThanOrEqual(under.x * 32);
          expect(position.x + width).toBeLessThanOrEqual(
            (under.x + under.width) * 32 + 1
          );
        }
      }
    }
  });

  it('can be won with the keyboard', () => {
    const { scene, pilot } = play(first);
    const { tags } = levels[0].html;
    const { platforms } = create().html;
    const top = platforms[platforms.length - 1];
    // One tag on each row, from the top one down to the lowest
    const rows = tags.map((_, i) => platforms.length - 1 - i);
    pilot.solve(tags, 'html', rows, (top.x + top.width / 2) * 32);
    expect(pilot.won).toBe(true);
    expect(scene['winChecker']!.isCorrect()).toBe(true);
  });

  it('lets nobody and nothing out', () => {
    const { game, pilot } = play(first);
    const highest = create().html.platforms.length - 1;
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
        expect(position.y + dimensions.y).toBeLessThanOrEqual(16 * 32);
      }
    }
    pilot.climbTo(-1);
    game.press('ArrowDown');
    game.step(60);
    const { position, dimensions } = pilot.player.collider;
    expect(position.y + dimensions.y).toBe(16 * 32);
  });
});

describe.each(EVERYWHERE)('The $name ($kind)', place => {
  const { name, kind, create, first } = place;
  beforeEach(() => useScreen(kind));

  it('has nothing that covers anything else', () => {
    const { scene } = play(first + 9);
    const { focus } = scene;
    const find = <T extends Node2D>(type: new (...args: never[]) => T) =>
      Query.childrenByType(type as never, scene) as T[];
    const controls = [
      ...find(SpriteButton),
      ...find(Sign),
      ...find(SolutionBoard),
    ].map(rectOf);
    expect(controls).toHaveLength(5);
    // The prize at the end of the trail has a lot of air around it
    const trail = rectOf(find(StepTrail)[0]);
    const line = { ...trail, y: trail.y + trail.height / 2 - 4, height: 8 };
    const everything = [...controls, line];
    everything.forEach((rect, i) => {
      expect(inside(rect, focus), `${i}`).toBe(true);
      everything
        .slice(i + 1)
        .forEach((other, j) =>
          expect(overlap(rect, other), `${i} and ${i + 1 + j}`).toBe(false)
        );
      // From above the highest tags down to the ground
      const { platforms } = create().html;
      const top = (platforms[platforms.length - 1].y - 1) * 32;
      const { left, right } = place;
      const tags = {
        x: left * 32,
        y: top,
        width: (right - left) * 32,
        height: 16 * 32 - top,
      };
      expect(overlap(rect, tags), `${i}`).toBe(false);
    });
  });

  it('has menus that fit', () => {
    for (const open of ['pause', 'settings', 'win']) {
      const { scene } = play(first + 9);
      const ui = scene['uiManager']!;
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
    const { canvas } = play(shown(place), true).game;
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

  it('moves the board and the controls, but no tag', () => {
    useScreen('upright');
    const { scene, game, look, pilot } = play(shown(place));
    const upright = summary(scene);
    const tags = () =>
      Query.childrenByType(Tag, scene).map(({ position }) => position);
    const [before, player] = [tags(), pilot.player.position];
    useScreen('sideways');
    scene.adaptToScreen();
    look();
    game.step();
    expect(scene.focus.width).toBeGreaterThan(scene.focus.height);
    expect(summary(scene)).toEqual(summary(play(shown(place)).scene));
    expect(tags()).toEqual(before);
    expect(pilot.player.position).toEqual(player);
    useScreen('upright');
    scene.adaptToScreen();
    expect(summary(scene)).toEqual(upright);
  });

  it('keeps an open menu open, and the trail as long as it was', () => {
    useScreen('sideways');
    const { scene } = play(shown(place));
    scene['uiManager']!.showWinMenu();
    useScreen('upright');
    scene.adaptToScreen();
    const [menu] = scene['uiManager']!['winMenu']!.children as Node2D[];
    expect(inside(rectOf(menu), scene.focus)).toBe(true);
    const [trail] = Query.childrenByType(StepTrail, scene).filter(
      ({ globalScale, width }) => globalScale * width === 7 * 32 - 0.5
    );
    expect(trail).toMatchObject({ done: 9, here: undefined });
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
