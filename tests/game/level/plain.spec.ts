import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Scene, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import {
  Character,
  getTagSize,
  Platform,
  SpriteButton,
  Tag,
} from '@game/entities';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene, LEVELS } from '@game/scenes';
import type { Rect, ScreenKind } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import { Sign } from '@gui';
import { LevelBuilder } from '@src/game/scenes/level/LevelBuilder';
import type { LevelData } from '@src/game/scenes/level/LevelData';
import { createPlainRoom } from '@src/game/scenes/level/places';
import PlayerSwitchButton from '@src/game/scenes/level/PlayerSwitchButton';
import SolutionBoard from '@src/game/scenes/level/SolutionBoard';
import { WinConditionChecker } from '@src/game/scenes/level/WinConditionChecker';
import { Autopilot } from '@tests/helpers/autopilot';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { readRGBA } from '@tests/helpers/pixels';
import { seedRandom } from '@tests/helpers/random';
import { expectTabsBelowBoard } from '@tests/helpers/tabs';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const MODES: GameMode[] = ['html', 'css'];
const KINDS: ScreenKind[] = ['computer', 'sideways', 'upright'];
const TILE = 32;

function useScreen(kind: ScreenKind) {
  GlobalContext.set('deviceInfo', { isMobile: kind !== 'computer' });
  const [width, height] = kind === 'upright' ? [390, 844] : [844, 390];
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(height);
}

beforeEach(async () => {
  localStorage.clear();
  DeviceSettings['instance'] = undefined;
  DeviceSettings.getInstance().playStyle = 'minimal';
  LevelProgressionManager['instance'] = undefined as never;
  await loadGameAssets();
  seedRandom(7);
});
afterEach(() => useScreen('computer'));

function play(mode: GameMode, level = 1, draw = false) {
  const game = draw ? new Game() : new Game().withoutDrawing();
  const scene = game.load(
    new GameLevelScene(mode, level, {
      onNext: vi.fn(),
      onMap: vi.fn(),
      onPlayStyleChange: vi.fn(),
    }),
    true
  );
  const { x, y, width, height } = scene.focus;
  game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
  game.step(60);
  return { game, scene, pilot: new Autopilot(game, scene) };
}
const find = <T extends Node2D>(
  scene: GameLevelScene,
  type: new (...args: never[]) => T
) => Query.childrenByType(type as never, scene) as T[];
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
  a.x >= b.x &&
  a.y >= b.y &&
  a.x + a.width <= b.x + b.width &&
  a.y + a.height <= b.y + b.height;
/** The board, the tabs and the menu button. The sign has another length. */
const findControls = (scene: GameLevelScene) => [
  ...find(scene, SolutionBoard),
  ...find(scene, SpriteButton).filter(b => !(b instanceof PlayerSwitchButton)),
];

describe('The plain room of minimal mode', () => {
  it('is the same in all levels, with CSS and without', () => {
    const seen = new Set<string>();
    const rows = new Set<string>();
    for (const mode of MODES) {
      for (let level = 1; level <= 50; level += 1) {
        const scene = new GameLevelScene(mode, level);
        seen.add(
          JSON.stringify([scene.focus, findControls(scene).map(rectOf)])
        );
        const ys = find(scene, Platform).map(({ position: { y } }) => y);
        rows.add([...new Set(ys)].join());
      }
    }
    expect(seen.size).toBe(1);
    expect(rows.size).toBe(1);
  });

  it('has equally wide platforms everywhere', () => {
    const { html } = createPlainRoom('html');
    const both = createPlainRoom('css');
    for (const { platforms } of [html, both.html, both.css!]) {
      expect(platforms.map(({ width }) => width)).toEqual(Array(6).fill(10));
    }
  });

  it.each(['computer', 'sideways'] as const)(
    'has room for every solution and every start (%s)',
    kind => {
      useScreen(kind);
      for (const mode of MODES) {
        for (const level of LEVELS[`${mode}Levels`] as LevelData[]) {
          const name = `${mode} ${level.id}`;
          for (const type of MODES) {
            const platforms = createPlainRoom(mode)[type]?.platforms ?? [];
            let [at, used] = [0, 0];
            for (const text of level[type]?.tags ?? []) {
              const { width } = getTagSize(text);
              if (used + width > platforms[at].width * TILE) {
                at += 1;
                used = 0;
              }
              expect(at, name).toBeLessThan(platforms.length);
              // Nobody puts them exactly where they should be
              used += width + 20;
            }
          }
          for (let seed = 1; seed <= 5; seed += 1) {
            seedRandom(level.id * 100 + seed);
            const scene = new Scene();
            const place = createPlainRoom(mode);
            new LevelBuilder(scene, level, mode, place).build();
            const checker = new WinConditionChecker(scene, level, mode);
            expect(checker.isCorrect(), name).toBe(false);
            for (const tag of Query.childrenByType(Tag, scene)) {
              const { position, width, height, tagType } = tag;
              const isOnOne = place[tagType]!.platforms.some(
                platform =>
                  platform.y * TILE - 4 === position.y + height &&
                  platform.x * TILE <= position.x &&
                  (platform.x + platform.width) * TILE + 1 >= position.x + width
              );
              expect(isOnOne, name).toBe(true);
            }
          }
        }
      }
    }
  );

  it.each(MODES)('moves nothing but the character (%s)', mode => {
    const { scene, game, pilot } = play(mode, 50, true);
    const animated = find(scene, AnimatedSprite);
    expect(animated.length).toBeGreaterThan(0);
    for (const sprite of animated) {
      const isOfCharacter = find(scene, Character).some(character =>
        [character, character.ghost].some(node =>
          Query.childrenByType(AnimatedSprite, node).includes(sprite)
        )
      );
      expect(isOfCharacter).toBe(true);
    }

    const { x: left, y: top, width } = scene.focus;
    const { position } = pilot.player;
    const isAtPlayer = (x: number, y: number) =>
      Math.abs(x + left - position.x) < 48 &&
      Math.abs(y + top - position.y) < 48;
    const before = readRGBA(game.canvas);
    let hasMoved = false;
    for (let i = 0; i < 12; i += 1) {
      game.step(7);
      const now = readRGBA(game.canvas);
      for (let at = 0; at < now.length; at += 4) {
        if (now[at] === before[at] && now[at + 1] === before[at + 1]) continue;
        const [x, y] = [(at / 4) % width, Math.floor(at / 4 / width)];
        if (!isAtPlayer(x, y)) throw new Error(`Something moves at ${x}, ${y}`);
        hasMoved = true;
      }
    }
    // Else this test would see nothing at all
    expect(hasMoved).toBe(true);
  });

  it.each(KINDS)('has nothing that covers anything else (%s)', kind => {
    useScreen(kind);
    for (const mode of MODES) {
      const { scene } = play(mode, 50);
      const controls = [...findControls(scene), ...find(scene, Sign)].map(
        rectOf
      );
      expect(controls).toHaveLength(5);
      // What one can stand on, with room for somebody. Tags are not higher.
      const taken = find(scene, Platform).map(({ position, width }) => ({
        x: position.x,
        y: position.y - 28,
        width,
        height: 28,
      }));
      // The wall in the middle
      taken.push({ x: 11 * TILE, y: -24, width: TILE, height: 500 });
      controls.forEach((rect, i) => {
        expect(inside(rect, scene.focus), `${i}`).toBe(true);
        [...controls.slice(i + 1), ...taken].forEach((other, j) =>
          expect(overlap(rect, other), `${mode} ${i} and ${j}`).toBe(false)
        );
      });
    }
  });

  it.each(KINDS)('has the tabs right below the solution board (%s)', kind => {
    useScreen(kind);
    for (const mode of MODES) expectTabsBelowBoard(play(mode, 50).scene);
  });

  it.each(KINDS)('has menus that fit (%s)', kind => {
    useScreen(kind);
    for (const open of ['pause', 'settings', 'win']) {
      const { scene } = play('css', 50);
      const ui = scene['uiManager']!;
      if (open === 'win') {
        ui.showWinMenu();
      } else {
        ui.showPauseMenu();
        if (open === 'settings') ui['openSettings']();
      }
      const [menu] = (ui['winMenu'] ?? ui['pauseMenu'])!.children as Node2D[];
      expect(inside(rectOf(menu), scene.focus), open).toBe(true);
    }
  });

  it.each([
    ['html', 'html', 1, 22],
    ['css', 'html', 1, 11],
    ['css', 'css', 12, 22],
  ] as const)(
    'lets nobody out (%s level, %s side)',
    (mode, side, left, right) => {
      const { game, pilot } = play(mode);
      if (side === 'css') game.tap('Shift');
      for (const row of [-1, 5]) {
        for (const key of ['ArrowLeft', 'ArrowRight']) {
          pilot.climbTo(row);
          game.press(key);
          game.press('ArrowUp');
          game.step(240);
          game.release('ArrowUp');
          game.release(key);
          game.step(60);
          const { position, dimensions } = pilot.player.collider;
          expect(position.x).toBeGreaterThanOrEqual(left * TILE);
          expect(position.x + dimensions.x).toBeLessThanOrEqual(right * TILE);
          expect(position.y).toBeGreaterThanOrEqual(-24);
          expect(position.y + dimensions.y).toBeLessThanOrEqual(15 * TILE);
        }
      }
    },
    30_000
  );
});

describe('Whoever waits', () => {
  const frames = ({ game, scene }: ReturnType<typeof play>, index: number) => {
    const character = find(scene, Character)[index];
    const seen = new Set<unknown>();
    for (let i = 0; i < 60; i += 1) {
      game.step();
      const [sprite] = character.figure.children as AnimatedSprite[];
      seen.add(sprite.currentFrame);
    }
    return seen.size;
  };

  it('stands still in the plain room, until it is their turn', () => {
    const level = play('css');
    expect(frames(level, 0)).toBeGreaterThan(1);
    expect(frames(level, 1)).toBe(1);
    level.game.tap('Shift');
    expect(frames(level, 0)).toBe(1);
    expect(frames(level, 1)).toBeGreaterThan(1);
  });

  it('still breathes in story mode', () => {
    DeviceSettings.getInstance().playStyle = 'story';
    const level = play('css');
    expect(frames(level, 0)).toBeGreaterThan(1);
    expect(frames(level, 1)).toBeGreaterThan(1);
  });
});
