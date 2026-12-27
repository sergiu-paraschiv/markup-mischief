import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Vector } from '@engine/core';
import { AnimatedSprite, type Node2D } from '@engine/elements';
import { Tag } from '@game/entities';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene } from '@game/scenes';
import type { ScreenKind } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import { Balloon, Text } from '@gui';
import {
  CAPTAIN_JOKES,
  CAPTAIN_LEVEL_LINES,
  type LevelLines,
  type Words,
} from '@src/game/scenes/level/captainLines';
import type LevelCaptain from '@src/game/scenes/level/LevelCaptain';
import { getGlyph } from '@src/gui/text/pixelFont';
import { Autopilot } from '@tests/helpers/autopilot';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const KINDS: ScreenKind[] = ['computer', 'sideways', 'upright'];
const LINES = CAPTAIN_LEVEL_LINES.html;
const LESSON = LINES[1].lesson!;
const withKeys = (words: Words) =>
  typeof words === 'string' ? words : words.keyboard;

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

const captainOf = (scene: GameLevelScene) => scene['captain'] as LevelCaptain;

function play(level = 2, draw = false, mode: GameMode = 'html') {
  const game = draw ? new Game() : new Game().withoutDrawing();
  const noop = () => undefined;
  const scene = game.load(
    new GameLevelScene(mode, level, { onNext: noop, onMap: noop }),
    true
  );
  const { x, y, width, height } = scene.focus;
  game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
  const captain = captainOf(scene);
  /** Lets time go by, faster than the game would */
  const wait = (seconds: number) => game.step(seconds * 10, 100);
  /** Everything he says within a time */
  const listen = (seconds: number) => {
    const words: string[] = [];
    let last = captain.words;
    for (let i = 0; i < seconds * 10; i += 1) {
      game.step(1, 100);
      if (captain.words !== undefined && captain.words !== last) {
        words.push(captain.words);
      }
      last = captain.words;
    }
    return words;
  };
  const ask = () => {
    captain['button'].getButtonElement().click();
    return captain.words;
  };
  const balloons = () =>
    Query.childrenByType(Balloon, scene).filter(({ isHidden, parent }) => {
      return !isHidden && !parent!.isHidden;
    });
  const pilot = new Autopilot(game, scene);
  return { game, scene, captain, wait, listen, ask, balloons, pilot };
}

describe('Where the captain is', () => {
  it('is in all HTML levels, but only in story mode', () => {
    const isThere = (mode: GameMode, level: number) =>
      captainOf(new GameLevelScene(mode, level)) !== undefined;
    for (let level = 1; level <= 50; level += 1) {
      expect(isThere('html', level), `${level}`).toBe(true);
    }
    expect(isThere('css', 1)).toBe(false);
    DeviceSettings.getInstance().playStyle = 'minimal';
    expect(isThere('html', 1)).toBe(false);
  });

  it('is another place when the phone is turned, and he goes on talking', () => {
    useScreen('sideways');
    const { game, scene, captain, balloons, wait } = play();
    wait(1);
    const { words, position } = captain;
    expect(words).toBe(LINES[2].tips[0]);
    useScreen('upright');
    scene.adaptToScreen();
    game.step();
    expect(captain.position).not.toEqual(position);
    expect(captain.words).toBe(words);
    expect(balloons()).toHaveLength(1);
    useScreen('sideways');
    scene.adaptToScreen();
    expect(captain.position).toEqual(position);
  });

  it('is behind the rim of the crow’s nest, but only there', () => {
    useScreen('sideways');
    const { scene, captain, game } = play(31);
    const { cover } = scene['place'].arrangements.sideways.captain!;
    expect(cover).toBeDefined();
    const { children } = captain;
    expect(children.indexOf(cover!)).toBeGreaterThan(
      children.indexOf(captain['body'])
    );
    useScreen('upright');
    scene.adaptToScreen();
    game.step();
    expect(captain.children).not.toContain(cover);
    useScreen('sideways');
    scene.adaptToScreen();
    expect(captain.children).toContain(cover);
  });

  it('looks at the player', () => {
    useScreen('upright');
    const { scene, captain, pilot, game } = play();
    const [body] = Query.childrenByType(AnimatedSprite, captain);
    pilot.walkTo(4.6 * 32);
    game.step();
    expect(body.flipH).toBe(true);
    pilot.walkTo(12 * 32);
    game.step();
    expect(body.flipH).toBe(false);
    expect(scene['hasWon']).toBe(false);
  });
});

describe('What the captain says', () => {
  /** In some levels, and the jokes */
  const linesOf = (levels: LevelLines[]): string[] => [
    ...CAPTAIN_JOKES,
    ...levels.flatMap(({ tips, lesson }) => [
      ...tips,
      ...Object.values(lesson ?? {}).flatMap((words: Words) =>
        typeof words === 'string' ? [words] : Object.values(words)
      ),
    ]),
  ];
  const all = linesOf(
    Object.values(CAPTAIN_LEVEL_LINES).flatMap(Object.values)
  );

  it('can be written in the font of the game', () => {
    const unknown = getGlyph('\u0000');
    for (const line of all) {
      for (const char of line) {
        expect(getGlyph(char), `${char} in ${line}`).not.toBe(unknown);
      }
    }
  });

  it.each(
    [1, 11, 21, 31, 41].flatMap(first =>
      KINDS.map(kind => [first, kind] as const)
    )
  )('has room beside everything else (from level %i, %s)', (first, kind) => {
    useScreen(kind);
    const { captain, scene } = play(first);
    const { balloon: area } = scene['place'].arrangements[kind].captain!;
    const levels = Object.entries(LINES).filter(
      ([level]) => +level >= first && +level < first + 10
    );
    expect(levels).toHaveLength(10);
    for (const line of linesOf(levels.map(([, lines]) => lines))) {
      captain['say'](line);
      const { position, width, height } = captain['balloon'] as Node2D;
      expect(position.x, line).toBeGreaterThanOrEqual(area.x);
      expect(position.y, line).toBeGreaterThanOrEqual(area.y);
      expect(position.x + width, line).toBeLessThanOrEqual(area.x + area.width);
      expect(position.y + height, line).toBeLessThanOrEqual(
        area.y + area.height + 1
      );
    }
  });

  it('never says which tag goes where, except in the first level', () => {
    const order =
      /\b(inside|outside|before|after|then|goes?|opens?|close[sd]?)\b/i;
    for (const [level, { tips }] of Object.entries(LINES)) {
      if (level === '1') continue;
      for (const tip of tips) {
        const isAboutOrder = tip.includes('<') && order.test(tip);
        expect(isAboutOrder, `${level}: ${tip}`).toBe(false);
      }
    }
  });

  it('never is the whole solution', () => {
    for (const [level, { tips }] of Object.entries(LINES)) {
      const { html } = new GameLevelScene('html', Number(level))[
        'currentLevel'
      ];
      const pairs = html.tags.filter(tag => tag !== 'text').length;
      for (const tip of tips) {
        const tags = tip.match(/<[^>]+>/g) ?? [];
        // With more than one pair something is left to find out
        if (pairs > 2) expect(tags.length, tip).toBeLessThan(pairs);
      }
    }
  });
});

describe('When the captain talks', () => {
  it('gives a tip at the start, long enough to read it', () => {
    const { captain, wait, balloons } = play();
    expect(captain.words).toBeUndefined();
    wait(1);
    const [tip] = LINES[2].tips;
    expect(captain.words).toBe(tip);
    expect(balloons()).toHaveLength(1);
    wait(4);
    expect(captain.words).toBe(tip);
    wait(3);
    expect(captain.words).toBeUndefined();
    expect(balloons()).toHaveLength(0);
  });

  it('says the tip again when asked, and the next one while it is there', () => {
    const { captain, wait, ask } = play();
    const [one, two, three] = LINES[2].tips;
    wait(10);
    expect(captain.words).toBeUndefined();
    expect(ask()).toBe(one);
    expect(ask()).toBe(two);
    wait(10);
    expect(ask()).toBe(two);
    expect(ask()).toBe(three);
    expect(ask()).toBe(one);
  });

  it('answers without keeping the keyboard: space is for the tags', () => {
    const { captain, wait } = play();
    wait(1);
    const button = captain['button'].getButtonElement();
    expect(nameOf(button)).toBe('Ask the captain');
    button.focus();
    button.click();
    expect(document.activeElement).not.toBe(button);
  });

  it('helps those who do nothing, tells a few jokes, and then is silent', () => {
    const { wait, listen, game } = play();
    wait(10);
    const words = listen(400);
    expect(words.slice(0, 2)).toEqual(LINES[2].tips.slice(1));
    const jokes = words.slice(2);
    expect(jokes).toHaveLength(3);
    expect(new Set(jokes).size).toBe(3);
    jokes.forEach(joke => expect(CAPTAIN_JOKES).toContain(joke));
    expect(listen(200)).toEqual([]);
    // Somebody is there again
    game.tap('ArrowLeft');
    expect(listen(100).length).toBeGreaterThan(0);
  });

  it('tells no jokes while somebody plays, but helps after a while', () => {
    const { wait, listen, game } = play();
    wait(10);
    const words: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      game.tap(i % 2 ? 'ArrowLeft' : 'ArrowRight');
      words.push(...listen(10));
      if (i === 5) expect(words).toEqual([]);
    }
    expect(words).toEqual(LINES[2].tips.slice(1));
  });

  it('is silent behind a menu and goes on after it', () => {
    const { game, captain, wait, balloons, ask } = play();
    wait(2);
    const { words } = captain;
    expect(words).toBeDefined();
    game.tap('Escape');
    expect(balloons()).toHaveLength(0);
    expect(captain['button'].isVisible).toBe(false);
    wait(100);
    expect(ask()).toBe(words);
    expect(balloons()).toHaveLength(0);
    game.tap('Escape');
    expect(balloons()).toHaveLength(1);
    expect(captain.words).toBe(words);
    wait(8);
    expect(captain.words).toBeUndefined();
  });

  it('is silent when the level is won', () => {
    const { scene, pilot, balloons, wait, captain } = play();
    pilot.solve(['<em>', 'text', '</em>'], 'html', [2, 1, 0], 320);
    expect(pilot.won).toBe(true);
    captain['say']('Nobody hears this');
    wait(1);
    expect(balloons()).toHaveLength(0);
    expect(scene['uiManager']!['winMenu']).toBeDefined();
  });
});

describe('The lesson of the first level', () => {
  const pick = (built: ReturnType<typeof play>) => {
    const [tag] = Query.childrenByType(Tag, built.scene);
    built.pilot.carry(tag, 1, 320);
  };

  it('goes on with what the player does', () => {
    const { game, scene, captain, wait } = play(1);
    const look = (isAtTag: boolean, isHolding: boolean) => {
      Object.assign(scene, {
        tagInteraction: {
          update: () => undefined,
          isAtTag,
          getGrabbedTag: () => (isHolding ? {} : undefined),
        },
      });
      wait(2);
      return captain.words;
    };
    game.step();
    expect(look(false, false)).toBe(withKeys(LESSON.start));
    expect(look(true, false)).toBe(withKeys(LESSON.atTag));
    expect(look(false, false)).toBe(withKeys(LESSON.atTag));
    expect(look(true, true)).toBe(withKeys(LESSON.holding));
    expect(look(false, false)).toBe(LINES[1].tips[0]);
    expect(look(true, true)).toBe(LINES[1].tips[0]);
  });

  it('does not explain what the player has found out', () => {
    const built = play(1);
    pick(built);
    const { captain, pilot, wait } = built;
    expect(captain['lesson']).not.toBe('start');
    if (pilot.grabbed) built.game.tap(' ');
    wait(3);
    expect(captain['lesson']).toBe('done');
  });

  it('is said again when asked', () => {
    const { wait, ask, captain } = play(1);
    wait(12);
    expect(captain.words).toBeUndefined();
    expect(ask()).toBe(withKeys(LESSON.start));
    expect(ask()).toBe(withKeys(LESSON.start));
  });

  it('knows that a phone has no space key', () => {
    useScreen('sideways');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone Mobile');
    const { captain } = play(1);
    captain['say'](LESSON.atTag);
    expect(captain.words).toContain('GRAB');
    vi.restoreAllMocks();
  });
});

describe.each(KINDS)('The captain (%s)', kind => {
  it('is drawn as designed', async () => {
    useScreen(kind);
    const { game, captain } = play(5, true);
    game.step(90);
    expect(captain.words).toBe(LINES[5].tips[0]);
    await expectGolden(game.canvas, `game/level-captain-${kind}`);
  });
});

it('shows a question mark to those who point at him', async () => {
  const { game, captain } = play(5, true);
  captain['button']
    .getButtonElement()
    .dispatchEvent(new MouseEvent('mouseenter'));
  game.step(10);
  await expectGolden(game.canvas, 'game/level-captain-mark');
  // The balloon is there instead
  game.step(90);
  expect(captain['button']['mark'].isVisible).toBe(false);
  expect(Query.childrenByType(Text, captain).length).toBeGreaterThan(0);
});
