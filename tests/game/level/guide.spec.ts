import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Vector } from '@engine/core';
import { AnimatedSprite, type Node2D } from '@engine/elements';
import { Tag } from '@game/entities';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { GameLevelScene } from '@game/scenes';
import type { ScreenKind } from '@game/screen';
import { CharacterSelectionManager } from '@game';
import { DeviceSettings } from '@game/settings';
import { Balloon, Text } from '@gui';
import {
  GUIDE_JOKES,
  GUIDE_LINES,
  type GuideType,
  type LevelLines,
  type Words,
} from '@src/game/scenes/level/guideLines';
import type LevelGuide from '@src/game/scenes/level/LevelGuide';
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
const MODES: GameMode[] = ['html', 'css'];
const LINES = GUIDE_LINES.html;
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
  CharacterSelectionManager['instance'] = undefined as never;
  await loadGameAssets();
  seedRandom(7);
});
afterEach(() => useScreen('computer'));

const guideOf = (scene: GameLevelScene) => scene['guide'] as LevelGuide;

function play(level = 2, draw = false, mode: GameMode = 'html') {
  const game = draw ? new Game() : new Game().withoutDrawing();
  const noop = () => undefined;
  const scene = game.load(
    new GameLevelScene(mode, level, { onNext: noop, onMap: noop }),
    true
  );
  const { x, y, width, height } = scene.focus;
  game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
  const guide = guideOf(scene);
  /** Lets time go by, faster than the game would */
  const wait = (seconds: number) => game.step(seconds * 10, 100);
  /** Everything he says within a time */
  const listen = (seconds: number) => {
    const words: string[] = [];
    let last = guide.words;
    for (let i = 0; i < seconds * 10; i += 1) {
      game.step(1, 100);
      if (guide.words !== undefined && guide.words !== last) {
        words.push(guide.words);
      }
      last = guide.words;
    }
    return words;
  };
  const ask = () => {
    guide['button'].getButtonElement().click();
    return guide.words;
  };
  const balloons = () =>
    Query.childrenByType(Balloon, scene).filter(({ isHidden, parent }) => {
      return !isHidden && !parent!.isHidden;
    });
  const pilot = new Autopilot(game, scene);
  return { game, scene, guide, wait, listen, ask, balloons, pilot };
}

describe('Where the guide is', () => {
  it('is in all levels, but only in story mode', () => {
    const isThere = (mode: GameMode, level: number) =>
      guideOf(new GameLevelScene(mode, level)) !== undefined;
    for (let level = 1; level <= 50; level += 1) {
      expect(isThere('html', level), `html ${level}`).toBe(true);
      expect(isThere('css', level), `css ${level}`).toBe(true);
    }
    DeviceSettings.getInstance().playStyle = 'minimal';
    expect(isThere('html', 1)).toBe(false);
    expect(isThere('css', 1)).toBe(false);
  });

  it('is another place when the phone is turned, and he goes on talking', () => {
    useScreen('sideways');
    const { game, scene, guide, balloons, wait } = play();
    wait(1);
    const { words, position } = guide;
    expect(words).toBe(LINES[2].tips[0]);
    useScreen('upright');
    scene.adaptToScreen();
    game.step();
    expect(guide.position).not.toEqual(position);
    expect(guide.words).toBe(words);
    expect(balloons()).toHaveLength(1);
    useScreen('sideways');
    scene.adaptToScreen();
    expect(guide.position).toEqual(position);
  });

  it('is behind the rim of the crow’s nest, but only there', () => {
    useScreen('sideways');
    const { scene, guide, game } = play(31);
    const { cover } = scene['place'].arrangements.sideways.guide!;
    expect(cover).toBeDefined();
    const { children } = guide;
    expect(children.indexOf(cover!)).toBeGreaterThan(
      children.indexOf(guide['body'])
    );
    useScreen('upright');
    scene.adaptToScreen();
    game.step();
    expect(guide.children).not.toContain(cover);
    useScreen('sideways');
    scene.adaptToScreen();
    expect(guide.children).toContain(cover);
  });

  it('looks at the player', () => {
    useScreen('upright');
    const { scene, guide, pilot, game } = play();
    const [body] = Query.childrenByType(AnimatedSprite, guide);
    pilot.walkTo(4.6 * 32);
    game.step();
    expect(body.flipH).toBe(true);
    pilot.walkTo(12 * 32);
    game.step();
    expect(body.flipH).toBe(false);
    expect(scene['hasWon']).toBe(false);
  });
});

describe('What the guides say', () => {
  const linesOf = (levels: LevelLines[]): string[] => [
    ...levels
      .flatMap(({ tips, lesson }) => [...tips, ...Object.values(lesson ?? {})])
      .flatMap((words: Words) =>
        typeof words === 'string' ? [words] : Object.values(words)
      ),
  ];
  const jokes = Object.values(GUIDE_JOKES).flat();
  const all = [
    ...jokes,
    ...linesOf(Object.values(GUIDE_LINES).flatMap(Object.values)),
  ];

  it('can be written in the font of the game', () => {
    const unknown = getGlyph('\u0000');
    for (const line of all) {
      for (const char of line) {
        expect(getGlyph(char), `${char} in ${line}`).not.toBe(unknown);
      }
    }
  });

  it.each(
    MODES.flatMap(mode =>
      [1, 11, 21, 31, 41].flatMap(first =>
        KINDS.map(kind => [mode, first, kind] as const)
      )
    )
  )(
    'have room beside everything else (%s from %i, %s)',
    (mode, first, kind) => {
      useScreen(kind);
      const { guide, scene } = play(first, false, mode);
      const { balloon: area, tip } = scene['place'].arrangements[kind].guide!;
      const levels = Object.entries(GUIDE_LINES[mode]).filter(
        ([level]) => +level >= first && +level < first + 10
      );
      expect(levels).toHaveLength(10);
      const lines = linesOf(levels.map(([, lines]) => lines));
      for (const line of [...jokes, ...lines, ...(tip ? [tip] : [])]) {
        guide['say'](line);
        const { position, width, height } = guide['balloon'] as Node2D;
        expect(position.x, line).toBeGreaterThanOrEqual(area.x);
        expect(position.y, line).toBeGreaterThanOrEqual(area.y);
        expect(position.x + width, line).toBeLessThanOrEqual(
          area.x + area.width
        );
        expect(position.y + height, line).toBeLessThanOrEqual(
          area.y + area.height + 1
        );
      }
    }
  );

  it('never say which tag goes where, except in the first level', () => {
    const order =
      /\b(inside|outside|before|after|then|goes?|opens?|close[sd]?)\b/i;
    for (const mode of MODES) {
      for (const [level, lines] of Object.entries(GUIDE_LINES[mode])) {
        if (mode === 'html' && level === '1') continue;
        for (const tip of linesOf([lines])) {
          const isAboutOrder = tip.includes('<') && order.test(tip);
          expect(isAboutOrder, `${mode} ${level}: ${tip}`).toBe(false);
        }
      }
    }
  });

  it('never say who gets which style', () => {
    for (const [level, lines] of Object.entries(GUIDE_LINES.css)) {
      const { css } = new GameLevelScene('css', Number(level))['currentLevel'];
      const names = css!.tags
        .filter(tag => tag.endsWith('{'))
        .map(tag => `<${tag.slice(0, -1)}>`);
      const styles = css!.tags
        .filter(tag => tag.includes(':'))
        .map(tag => tag.split(':')[0]);
      expect(names.length * styles.length, level).toBeGreaterThan(0);
      for (const tip of linesOf([lines])) {
        const has = (parts: string[]) => parts.some(part => tip.includes(part));
        expect(has(names) && has(styles), `${level}: ${tip}`).toBe(false);
      }
    }
  });

  it('are never the whole solution', () => {
    for (const [level, { tips }] of Object.entries(LINES)) {
      const { html } = new GameLevelScene('html', Number(level))[
        'currentLevel'
      ];
      const pairs = html.tags.filter(tag => tag !== 'text').length;
      for (const tip of linesOf([{ tips }])) {
        const tags = tip.match(/<[^>]+>/g) ?? [];
        // With more than one pair something is left to find out
        if (pairs > 2) expect(tags.length, tip).toBeLessThan(pairs);
      }
    }
  });
});

describe('When the guide talks', () => {
  it('gives a tip at the start, long enough to read it', () => {
    const { guide, wait, balloons } = play();
    expect(guide.words).toBeUndefined();
    wait(1);
    const [tip] = LINES[2].tips;
    expect(guide.words).toBe(tip);
    expect(balloons()).toHaveLength(1);
    wait(4);
    expect(guide.words).toBe(tip);
    wait(3);
    expect(guide.words).toBeUndefined();
    expect(balloons()).toHaveLength(0);
  });

  it('says the tip again when asked, and the next one while it is there', () => {
    const { guide, wait, ask } = play();
    const [one, two, three] = LINES[2].tips;
    wait(10);
    expect(guide.words).toBeUndefined();
    expect(ask()).toBe(one);
    expect(ask()).toBe(two);
    wait(10);
    expect(ask()).toBe(two);
    expect(ask()).toBe(three);
    expect(ask()).toBe(one);
  });

  it('answers without keeping the keyboard: space is for the tags', () => {
    const { guide, wait } = play();
    wait(1);
    const button = guide['button'].getButtonElement();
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
    jokes.forEach(joke => expect(GUIDE_JOKES.Captain).toContain(joke));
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
    const { game, guide, wait, balloons, ask } = play();
    wait(2);
    const { words } = guide;
    expect(words).toBeDefined();
    game.tap('Escape');
    expect(balloons()).toHaveLength(0);
    expect(guide['button'].isVisible).toBe(false);
    wait(100);
    expect(ask()).toBe(words);
    expect(balloons()).toHaveLength(0);
    game.tap('Escape');
    expect(balloons()).toHaveLength(1);
    expect(guide.words).toBe(words);
    wait(8);
    expect(guide.words).toBeUndefined();
  });

  it('is silent when the level is won', () => {
    const { scene, pilot, balloons, wait, guide } = play();
    pilot.solve(['<em>', 'text', '</em>'], 'html', [2, 1, 0], 320);
    expect(pilot.won).toBe(true);
    guide['say']('Nobody hears this');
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
    const { game, scene, guide, wait } = play(1);
    const look = (isAtTag: boolean, isHolding: boolean) => {
      Object.assign(scene, {
        tagInteraction: {
          update: () => undefined,
          isAtTag,
          getGrabbedTag: () => (isHolding ? {} : undefined),
        },
      });
      wait(2);
      return guide.words;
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
    const { guide, pilot, wait } = built;
    expect(guide['lesson']).not.toBe('start');
    if (pilot.grabbed) built.game.tap(' ');
    wait(3);
    expect(guide['lesson']).toBe('done');
  });

  it('is said again when asked', () => {
    const { wait, ask, guide } = play(1);
    wait(12);
    expect(guide.words).toBeUndefined();
    expect(ask()).toBe(withKeys(LESSON.start));
    expect(ask()).toBe(withKeys(LESSON.start));
  });

  it('knows that a phone has no space key', () => {
    useScreen('sideways');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone Mobile');
    const { guide } = play(1);
    guide['say'](LESSON.atTag);
    expect(guide.words).toContain('GRAB');
    vi.restoreAllMocks();
  });
});

describe('The teacher in the CSS levels', () => {
  const choose = (scene: GameLevelScene | undefined, type: string) => {
    CharacterSelectionManager.getInstance().setSelectedCharacterType(
      type as never
    );
    scene?.changePlayer1Character();
  };
  const nameOfButton = (guide: LevelGuide) =>
    nameOf(guide['button'].getButtonElement());

  it('is somebody who does not play', () => {
    const { guide } = play(1, false, 'css');
    expect(nameOfButton(guide)).toBe('Ask Crabby');
    choose(undefined, 'Crabby');
    expect(nameOfButton(play(1, false, 'css').guide)).toBe('Ask Pink Star');
    choose(undefined, 'FierceTooth');
    expect(nameOfButton(play(1, false, 'css').guide)).toBe('Ask Crabby');
    // The captain does not play in these
    choose(undefined, 'Crabby');
    expect(nameOfButton(play(1).guide)).toBe('Ask the captain');
  });

  it('is replaced when the player becomes the same one', () => {
    const { guide, scene, balloons, wait, ask } = play(5, false, 'css');
    const [one, two] = GUIDE_LINES.css[5].tips;
    wait(1);
    expect(guide.words).toBe(one);
    // In the settings, while everybody is silent
    guide.isQuiet = true;
    choose(scene, 'Crabby');
    expect(nameOfButton(guide)).toBe('Ask Pink Star');
    expect(Query.childrenByType(AnimatedSprite, guide)).toHaveLength(1);
    expect(guide['button'].isVisible).toBe(false);
    expect(balloons()).toHaveLength(0);
    guide.isQuiet = false;
    expect(guide.words).toBe(one);
    expect(balloons()).toHaveLength(1);
    expect(ask()).toBe(two);
    choose(scene, 'PinkStar');
    expect(nameOfButton(guide)).toBe('Ask Crabby');
  });

  it('looks at who plays now', () => {
    const { guide, game, scene } = play(1, false, 'css');
    game.step();
    const looksLeft = () => {
      // The captain looks to the right in his pictures, the others do not
      const isTeacher = nameOfButton(guide) !== 'Ask the captain';
      return guide['body'].flipH !== isTeacher;
    };
    expect(scene['activePlayer']!.position.x).toBeGreaterThan(guide.position.x);
    expect(looksLeft()).toBe(false);
    choose(scene, 'Crabby');
    expect(looksLeft()).toBe(false);
    guide.watch(0, false, false);
    expect(looksLeft()).toBe(true);
    game.step();
    expect(looksLeft()).toBe(false);
  });

  it('knows that a phone has no shift key', () => {
    useScreen('sideways');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone Mobile');
    const { guide, wait } = play(1, false, 'css');
    wait(1);
    expect(guide.words).toContain('Tap his side');
    vi.restoreAllMocks();
  });

  it('says where there is no room for a note that sideways is better', () => {
    useScreen('upright');
    const { guide, scene, wait, ask } = play(42, false, 'css');
    const { tips } = GUIDE_LINES.css[42];
    const { tip } = scene['place'].arrangements.upright.guide!;
    wait(1);
    expect(tips.slice(1).map(ask)).toEqual(tips.slice(1));
    expect(ask()).toBe(tip);
    // It has worked, so he does not say it again
    useScreen('sideways');
    scene.adaptToScreen();
    expect(guide.words).toBe(tip);
    expect(ask()).toBe(tips[tips.length - 1]);
    expect(ask()).toBe(tips[0]);
  });

  it('tells jokes of his own', () => {
    const jokesOf = (type: string) => {
      choose(undefined, type);
      const { wait, listen } = play(2, false, 'css');
      wait(10);
      return listen(400).slice(GUIDE_LINES.css[2].tips.length - 1);
    };
    for (const [player, guide] of [
      ['PinkStar', 'Crabby'],
      ['Crabby', 'PinkStar'],
    ] as [string, GuideType][]) {
      const jokes = jokesOf(player);
      expect(jokes).toHaveLength(3);
      jokes.forEach(joke => expect(GUIDE_JOKES[guide]).toContain(joke));
    }
  });
});

/** The second level of each place has a teacher who says something short */
const SCHOOL = [
  ['sandbanks', 2],
  ['deck', 12],
  ['hold', 22],
  ['gun-deck', 32],
  ['chamber', 42],
] as const;
describe.each(SCHOOL)('The teacher (%s)', (name, level) => {
  it.each(KINDS)('is drawn as designed (%s)', async kind => {
    useScreen(kind);
    // Everybody can be one
    if (kind === 'sideways')
      localStorage.setItem('selectedCharacter', 'Crabby');
    const { game, guide } = play(level, true, 'css');
    game.step(90);
    expect(guide.words).toBe(GUIDE_LINES.css[level].tips[0]);
    await expectGolden(game.canvas, `game/level-teacher-${name}-${kind}`);
  });
});

describe.each(KINDS)('The captain (%s)', kind => {
  it('is drawn as designed', async () => {
    useScreen(kind);
    const { game, guide } = play(5, true);
    game.step(90);
    expect(guide.words).toBe(LINES[5].tips[0]);
    await expectGolden(game.canvas, `game/level-captain-${kind}`);
  });
});

it('shows a question mark to those who point at him', async () => {
  const { game, guide } = play(5, true);
  guide['button']
    .getButtonElement()
    .dispatchEvent(new MouseEvent('mouseenter'));
  game.step(10);
  await expectGolden(game.canvas, 'game/level-captain-mark');
  // The balloon is there instead
  game.step(90);
  expect(guide['button']['mark'].isVisible).toBe(false);
  expect(Query.childrenByType(Text, guide).length).toBeGreaterThan(0);
});
