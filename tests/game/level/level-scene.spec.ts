import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { GlobalContext, Query, Vector } from '@engine/core';
import { Character, HtmlPreview, SpriteButton, Tag } from '@game/entities';
import { GameMode, LevelProgressionManager } from '@game/progression';
import { AuthStateManager } from '@game/services';
import { GameLevelScene } from '@game/scenes';
import { CharacterSelectionManager } from '@game';
import { DeviceSettings } from '@game/settings';
import { makeTagTile } from '@src/game/scenes/level/LevelBuilder';
import { PlayerTagInteraction } from '@src/game/scenes/level/PlayerTagInteraction';
import { Autopilot } from '@tests/helpers/autopilot';
import { server } from '@tests/helpers/fakeAppwrite';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';
import { StepTrail, Text } from '@gui';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const PLAYER = { email: 'player@example.test', password: 'password' };

beforeEach(async () => {
  localStorage.clear();
  CharacterSelectionManager['instance'] = undefined as never;
  LevelProgressionManager['instance'] = undefined as never;
  DeviceSettings['instance'] = undefined;
  await loadGameAssets();
  seedRandom(7);
  server.reset();
  server.users.push({ $id: 'u1', name: '', ...PLAYER });
  await AuthStateManager.login(PLAYER.email, PLAYER.password);
});
afterEach(() => AuthStateManager.logout());

function play(
  mode: GameMode = 'html',
  level = 1,
  hasNext = true,
  draw = false,
  finished = level - 1
) {
  const game = draw ? new Game() : new Game().withoutDrawing();
  const onExit = vi.fn();
  const onNext = vi.fn();
  const onMap = vi.fn();
  LevelProgressionManager.getInstance().setMode(mode);
  const scene = game.load(
    new GameLevelScene(mode, level, {
      finished,
      onExit,
      onNext: hasNext ? onNext : undefined,
      onMap,
    }),
    true
  );
  game.step(60);
  const pilot = new Autopilot(game, scene);
  return { game, scene, onExit, onNext, onMap, pilot };
}
/** Only what the app shows of the level, but all of it */
function drawFocus(mode: GameMode, level: number) {
  const { game, scene } = play(mode, level, true, true);
  const { x, y, width, height } = scene.focus;
  game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
  game.step();
  return game.canvas;
}
const ui = (scene: GameLevelScene) => scene['uiManager']!;
const tags = (scene: GameLevelScene) => Query.childrenByType(Tag, scene);
const click = (
  element: { getButtonElement(): HTMLButtonElement } | undefined
) => element!.getButtonElement().click();
/** Buttons of the open menu, in order. */
const menuButtons = (game: Game) =>
  [...game.root.querySelectorAll('button')].filter(
    b => b.style.display !== 'none'
  );

describe('Playing with the keyboard only', () => {
  it('HTML level 1 can be won, is saved, and leads to the next level', async () => {
    const { scene, pilot, onNext, game } = play();
    expect(pilot.won).toBe(false);
    pilot.solve(['<a>', 'text', '</a>'], 'html', [2, 1, 0], 320);
    expect(scene['winChecker']!.getCurrentHtml()).toBe('<a> text </a>');
    expect(pilot.won).toBe(true);

    await vi.waitFor(() =>
      expect(server.collections['level_progression']).toMatchObject([
        { mode: 'html', level: 1, userEmail: PLAYER.email, isLatestRun: true },
      ])
    );
    expect(LevelProgressionManager.getInstance().getCurrentLevel()).toBe(2);

    game.step();
    const next = ui(scene)['winMenu'];
    expect(next).toBeDefined();
    scene['uiManager']!.showWinMenu();
    expect(ui(scene)['winMenu']).toBe(next);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('minimal mode can be won in the plain room', () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    const { pilot } = play();
    pilot.solve(['<a>', 'text', '</a>'], 'html', [4, 2, 0], 368);
    expect(pilot.won).toBe(true);
  });

  it('CSS level 1 needs both characters in the plain room, too', () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    const { scene, pilot, game } = play('css');
    pilot.solve(['<a>', 'text', '</a>'], 'html', [4, 2, 0], 190);
    expect(pilot.won).toBe(false);
    game.tap('Shift');
    pilot.solve(['a{', 'color:', 'green;', '}'], 'css', [5, 3, 2, 0], 510);
    expect(scene['winChecker']!.getCurrentCss()).toBe('a{ color: green; }');
    expect(pilot.won).toBe(true);
  }, 90_000);
});

describe('Carrying tags', () => {
  function carrying() {
    const built = play();
    const tag = tags(built.scene)[0];
    const { pilot, game } = built;
    pilot.climbTo(pilot['rowAt'](tag.position.y + tag.height));
    pilot.walkTo(tag.position.x + tag.width / 2);
    game.step(20);
    return { ...built, tag };
  }

  it('lights up only the tag that space would pick up', () => {
    const { scene, pilot, game } = carrying();
    const lit = tags(scene).filter(t => t['slice'].opacity === 0.8);
    expect(lit).toHaveLength(1);
    game.tap(' ');
    expect(pilot.grabbed).toBe(lit[0]);
    expect(tags(scene).filter(t => t['slice'].opacity === 0.8)).toHaveLength(0);
  });

  it('keeps the tag in front of the character until space is pressed again', () => {
    const { pilot, game, tag } = carrying();
    game.tap(' ');
    expect(pilot.grabbed).toBe(tag);
    const offset = () => tag.position.x + tag.width / 2 - pilot['centre'];
    game.press('ArrowRight');
    game.step(20);
    // The tag is placed before the physics step, so it trails by one frame.
    expect(Math.abs(offset() - 6)).toBeLessThan(2);
    game.release('ArrowRight');
    game.press('ArrowLeft');
    game.step(20);
    expect(Math.abs(offset() + 6)).toBeLessThan(2);
    game.release('ArrowLeft');
    game.tap(' ');
    expect(pilot.grabbed).toBeUndefined();
    game.step(60);
    const { x, y } = tag.position;
    game.press('ArrowRight');
    game.step(20);
    expect([tag.position.x, tag.position.y]).toEqual([x, y]);
  });

  describe.each([
    { size: 'small', isMobile: false },
    { size: 'big', isMobile: true },
  ])('with $size tags', ({ isMobile }) => {
    /** Somebody who holds a tag, on a platform with another one next to it */
    function holding() {
      GlobalContext.set('deviceInfo', { isMobile });
      const built = play();
      const { scene, pilot, game } = built;
      tags(scene).forEach(t => t.remove());
      pilot.climbTo(1, 320);
      const { position, dimensions } = pilot.player.collider;
      const floor = position.y + dimensions.y;
      const put = (x: number) => {
        const tag = makeTagTile(new Vector(x, 0), 'text', 'html');
        tag.position = new Vector(x, floor - tag.height - 1);
        scene.addChild(tag);
        return tag;
      };
      const [held, other] = [put(270), put(350)];
      game.step(40);
      pilot.walkTo(held.position.x + held.width / 2);
      game.step(20);
      game.tap(' ');
      expect(pilot.grabbed).toBe(held);
      const heightOf = (tag: Tag) => floor - tag.position.y - tag.height;
      const middleOf = (tag: Tag) => tag.position.x + tag.width / 2;
      return { ...built, held, other, floor, heightOf, middleOf };
    }
    afterEach(() => GlobalContext.set('deviceInfo', { isMobile: false }));

    it.each([-20, 0, 20])(
      'puts the tag on top of one on the same floor, %i pixels beside it',
      beside => {
        for (const wait of [0, 13, 200]) {
          const { pilot, game, held, other, heightOf, middleOf } = holding();
          pilot.walkTo(middleOf(other) + beside);
          // However long it was held
          game.step(wait);
          game.tap(' ');
          game.step(90);
          expect(heightOf(held)).toBeCloseTo(other.height, 0);
          expect(heightOf(other)).toBeCloseTo(0, 0);
        }
      }
    );

    it('puts it on the floor where there is no other', () => {
      const { pilot, game, held, heightOf } = holding();
      pilot.walkTo(290);
      game.tap(' ');
      game.step(90);
      expect(heightOf(held)).toBeCloseTo(0, 0);
    });

    it('puts it on the tag where the character stands, not higher', () => {
      const { pilot, game, held, other, heightOf, middleOf } = holding();
      const { player } = pilot;
      const { y } = other.position;
      player.position = new Vector(
        middleOf(other) - player.width / 2,
        y - player.colliderOffset.y - player.collider.dimensions.y - 1
      );
      game.step(40);
      // It is as high above the platform as before
      expect(heightOf(held)).toBeGreaterThan(other.height);
      expect(heightOf(held)).toBeLessThan(other.height + 4);
      game.tap(' ');
      game.step(90);
      expect(heightOf(held)).toBeCloseTo(other.height, 0);
    });

    it('reads the order as if the tag had landed already', () => {
      const { scene, pilot, game, held, other, middleOf } = holding();
      const { left, right } = pilot['platforms'].find(p => p.row === 1)!;
      const read = () => scene['winChecker']!.getCurrentHtml();
      Object.assign(held, { text: 'held' });
      Object.assign(other, { text: 'other' });
      const orderAt = (x: number) => {
        if (!pilot.grabbed) game.tap(' ');
        expect(pilot.grabbed).toBe(held);
        pilot.walkTo(x);
        game.step(20);
        const inHand = read();
        game.tap(' ');
        const orders = Array.from({ length: 60 }, () => {
          game.step();
          return read();
        });
        // Never another one on the way down
        expect(new Set([inHand, ...orders]).size).toBe(1);
        return inHand;
      };
      const room = held.width + 12;
      expect(middleOf(other) - room).toBeGreaterThan(left);
      expect(middleOf(other) + room).toBeLessThan(right);
      expect(orderAt(middleOf(other) - room)).toBe('held other');
      expect(orderAt(middleOf(other) + room)).toBe('other held');
      // On top of it, although further to the right
      expect(orderAt(middleOf(other) + 16)).toBe('held other');
    });

    it('keeps it at the same height, however long it is held', () => {
      const { game, held, heightOf } = holding();
      const heights = Array.from({ length: 200 }, () => {
        game.step();
        return heightOf(held);
      });
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
    });
  });

  it('shows the ghost only where the character is behind tags', () => {
    const { pilot, game, scene } = carrying();
    game.tap(' ');
    game.step(5);
    expect(pilot.player.ghost.isVisible).toBe(true);
    expect(pilot.player.ghost.clipRegion).toHaveLength(1);
    tags(scene).forEach(t => t.remove());
    scene['tagInteraction']!.releaseTag();
    game.step(5);
    expect(pilot.player.ghost.isVisible).toBe(false);
    expect(pilot.player.ghost.clipRegion).toBeUndefined();
  });

  it('picks the closest of several tags', () => {
    const { scene, pilot, game } = play();
    tags(scene).forEach(t => t.remove());
    const { x, y } = pilot.player.collider.position;
    const at = (dx: number) => new Tag(new Vector(x + dx, y + 5), 'ab');
    const [far, near, farther] = [at(-12), at(0), at(14)];
    [far, near, farther].forEach(t => scene.addChild(t));
    const interaction = new PlayerTagInteraction(scene, pilot.player);
    interaction.handleGrab();
    expect(interaction.getGrabbedTag()).toBe(near);
    game.step();
  });

  it('does nothing without a tag in reach', () => {
    const { scene, pilot, game } = play();
    tags(scene).forEach(t => t.remove());
    game.tap(' ');
    expect(pilot.grabbed).toBeUndefined();
  });

  it('drops the tag when switching characters', () => {
    const { pilot, game, scene } = play('css');
    const tag = tags(scene).find(t => t.tagType === 'html')!;
    pilot.climbTo(pilot['rowAt'](tag.position.y + tag.height));
    pilot.walkTo(tag.position.x + tag.width / 2);
    game.step(20);
    game.tap(' ');
    expect(pilot.grabbed).toBeDefined();
    game.tap('Shift');
    expect(pilot.grabbed).toBeUndefined();
  });

  it('is not a win while the last tag is still in hand', () => {
    seedRandom(2);
    const { pilot, scene, game } = play();
    // Beside the last one, which would be in the right place below it
    pilot.solve(['<a>', 'text'], 'html', [2, 1], 380);
    expect(pilot.won).toBe(false);
    const last = tags(scene).find(t => t.text === '</a>')!;
    pilot.climbTo(pilot['rowAt'](last.position.y + last.height));
    pilot.walkTo(last.position.x + last.width / 2);
    game.step(20);
    game.tap(' ');
    pilot.climbTo(0);
    expect(scene['winChecker']!.isCorrect()).toBe(true);
    expect(pilot.won).toBe(false);
    game.tap(' ');
    game.step(2);
    expect(pilot.won).toBe(true);
  });
});

describe('Two characters', () => {
  it('Shift hands control over and back', () => {
    const { scene, game } = play('css');
    const [one, two] = [scene['player1']!, scene['player2']!];
    const start = [one.position.x, two.position.x];
    const walk = () => {
      game.press('ArrowRight');
      game.step(20);
      game.release('ArrowRight');
      game.step(40);
    };
    walk();
    expect(one.position.x).toBeGreaterThan(start[0]);
    expect(two.position.x).toBe(start[1]);
    game.tap('Shift');
    const before = one.position.x;
    walk();
    expect(one.position.x).toBe(before);
    expect(two.position.x).toBeGreaterThan(start[1]);
    game.tap('Shift');
    expect(scene['activePlayer']).toBe(one);
  });

  it('clicking the other half of the plain room does the same', () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    const { scene } = play('css');
    const [area] = ui(scene)['playerSwitchButtons'];
    expect(area.size).toEqual(new Vector(320, 220));
    expect(area.position.x).toBe(384);
    click(area);
    expect(scene['activePlayer']).toBe(scene['player2']);
    expect(area.position.x).toBe(32);
  });

  it('Shift does nothing in HTML mode', () => {
    const { scene, game } = play();
    game.tap('Shift');
    scene['switchActivePlayer']();
    expect(scene['activePlayer']).toBe(scene['player1']);
  });
});

describe('Preview', () => {
  const shown = (scene: GameLevelScene) =>
    Query.childrenByType(HtmlPreview, scene)[0]['htmlContent'];

  it('shows the solution, or the current result after Ctrl or a click', () => {
    const { scene, game } = play();
    expect(shown(scene)).toBe('<a> text </a>');
    game.tap('Control');
    expect(shown(scene)).toBe(scene['winChecker']!.getCurrentHtml());
    expect(shown(scene)).not.toBe('<a> text </a>');
    const press = (label: string) =>
      [...game.root.querySelectorAll('button')]
        .find(button => nameOf(button) === label)!
        .click();
    press('Solution');
    game.step();
    expect(shown(scene)).toBe('<a> text </a>');
    press('Current result');
    game.step();
    expect(shown(scene)).not.toBe('<a> text </a>');
  });

  it('includes the CSS in CSS mode', () => {
    const { scene, game } = play('css');
    const preview = Query.childrenByType(HtmlPreview, scene)[0];
    expect(preview['cssContent']).toBe('a{ color: green; }');
    game.tap('Control');
    expect(preview['cssContent']).toBe(scene['winChecker']!.getCurrentCss());
  });

  it('does not flip the preview with space after clicking "Solution"', async () => {
    const { scene, game } = play();
    const button = [...game.root.querySelectorAll('button')].find(
      button => nameOf(button) === 'Current result'
    )!;
    button.focus(); // what a click does
    button.click();
    game.step();
    // Longer than it takes to give the focus to something
    await new Promise(resolve => setTimeout(resolve, 150));
    expect(document.activeElement).toBe(document.body);
    await userEvent.keyboard(' ');
    expect(ui(scene)['solutionTabs']!.selected).toBe('result');
  });
});

describe('Menus', () => {
  it('Escape and the menu button open and close the pause menu', () => {
    const { scene, game } = play();
    game.tap('Escape');
    expect(ui(scene).isPauseMenuShown()).toBe(true);
    ui(scene).showPauseMenu();
    game.tap('Escape');
    expect(ui(scene).isPauseMenuShown()).toBe(false);
    ui(scene).hidePauseMenu();
    click(ui(scene)['menuButton']);
    expect(ui(scene).isPauseMenuShown()).toBe(true);
    expect(ui(scene)['menuButton']!.isVisible).toBe(false);
  });

  /** Clicks the nth button that appeared with the menu. */
  function openAndClick(built: ReturnType<typeof play>, index: number) {
    const { game } = built;
    const before = new Set(menuButtons(game));
    game.tap('Escape');
    const added = [...game.root.querySelectorAll('button')].filter(
      b => !before.has(b)
    );
    added[index].click();
    game.step();
  }

  it('Continue closes it, Exit leaves the level', () => {
    const built = play();
    openAndClick(built, 0);
    expect(ui(built.scene).isPauseMenuShown()).toBe(false);
    expect(built.onExit).not.toHaveBeenCalled();
    built.game.tap('Escape');
    click(byLabel(built.scene, 'Exit'));
    expect(built.onExit).toHaveBeenCalledTimes(1);
    expect(built.onMap).not.toHaveBeenCalled();
  });

  it('has only one way out of the level', () => {
    const { game, scene } = play();
    const before = new Set(Query.childrenByType(SpriteButton, scene));
    game.tap('Escape');
    const names = Query.childrenByType(SpriteButton, scene)
      .filter(button => !before.has(button))
      .map(button => nameOf(button.getButtonElement()));
    expect(names).toEqual(['Continue - HTML level 1', 'Settings', 'Exit']);
  });

  it.each([
    { finished: 22, text: '8 more levels to the 3rd Map Piece' },
    { finished: 30, text: 'You found the 3rd Map Piece!' },
  ])('says how far it is: $text', ({ finished, text }) => {
    const { game, scene } = play('html', 23, true, false, finished);
    game.tap('Escape');
    const texts = Query.childrenByType(Text, scene).map(({ text }) => text);
    expect(texts).toContain(text);
    expect(texts).toContain('HTML level 23');
  });

  it('only has the number in minimal mode', () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    const { game, scene } = play('html', 23, true, false, 22);
    game.tap('Escape');
    const texts = Query.childrenByType(Text, scene).map(({ text }) => text);
    expect(texts).toContain('22 of 50 done');
    expect(Query.childrenByType(StepTrail, scene)).toHaveLength(0);
  });

  const byLabel = (scene: GameLevelScene, label: string) =>
    Query.childrenByType(SpriteButton, scene).find(
      button => nameOf(button.getButtonElement()) === label
    )!;

  it('Settings go back to the menu, with the arrow and with Escape', () => {
    const built = play();
    const { game, scene } = built;
    openAndClick(built, 1);
    expect(byLabel(scene, 'Crabby')).toBeDefined();
    expect(byLabel(scene, 'Continue - HTML level 1')).toBeUndefined();
    // It decides about everything around the levels
    expect(byLabel(scene, 'Minimal')).toBeUndefined();
    click(byLabel(scene, 'Back'));
    expect(byLabel(scene, 'Continue - HTML level 1')).toBeDefined();
    click(byLabel(scene, 'Settings'));
    game.tap('Escape');
    expect(byLabel(scene, 'Crabby')).toBeUndefined();
    expect(byLabel(scene, 'Continue - HTML level 1')).toBeDefined();
    game.tap('Escape');
    expect(ui(scene).isPauseMenuShown()).toBe(false);
    // And from the settings to the menu again, not to them
    game.tap('Escape');
    expect(byLabel(scene, 'Continue - HTML level 1')).toBeDefined();
  });

  it('crisp text shows at once, but not through the menu', () => {
    const built = play('html', 1, true, true);
    const levelName = () =>
      Query.childrenByType(Text, built.scene).find(
        ({ text }) => text === 'LEVEL 1'
      )!.position;
    const before = levelName();
    openAndClick(built, 1);
    click(byLabel(built.scene, 'Crisp'));
    built.game.step(2);
    const texts = [...built.game.root.querySelectorAll('div')];
    const find = (label: string) => texts.find(e => e.textContent === label)!;
    expect(find('Crisp').style.clipPath).toBe('');
    expect(find('Menu')).toBeUndefined(); // that button is hidden
    expect(find('SOLUTION')).toBeDefined();
    expect(levelName()).toEqual(before);
    click(byLabel(built.scene, 'Pixel'));
    built.game.step();
    expect(levelName()).toEqual(before);
    expect(find('Crisp').isConnected).toBe(false);
  });

  it('choosing another character changes the player at once', () => {
    const built = play();
    openAndClick(built, 1);
    click(byLabel(built.scene, 'Crabby'));
    expect(localStorage.getItem('selectedCharacter')).toBe('Crabby');
    expect((built.scene['player1'] as Character)['assetName']).toBe(
      'The Crusty Crew Crabby'
    );
  });

  it('has the arrow keys for the win menu, not for the player', () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { game, scene, pilot } = play('css');
    scene['hasWon'] = true;
    scene['activePlayer']!.enabled = false;
    ui(scene).showWinMenu();
    game.step();
    vi.advanceTimersByTime(100);
    vi.useRealTimers();
    const { x } = pilot.player.position;
    game.press('ArrowRight');
    game.step(20);
    expect(pilot.player.position.x).toBe(x);
    expect(nameOf(document.activeElement!)).toBe('Map');
    game.tap('Shift'); // Would hand control to the other character
    expect(scene['activePlayer']!.enabled).toBe(false);
  });

  it('stands still behind the pause menu', () => {
    const { game, pilot } = play();
    game.tap('Escape');
    const x = pilot.player.position.x;
    game.press('ArrowRight');
    game.step(20);
    expect(pilot.player.position.x !== x).toBe(false);
  });

  it('does not open the pause menu on top of the win menu', () => {
    const { game, scene } = play();
    ui(scene).showWinMenu();
    game.tap('Escape');
    expect(ui(scene).isPauseMenuShown()).toBe(false);
  });
});

describe('After a win', () => {
  const byLabel = (scene: GameLevelScene, label: string) =>
    Query.childrenByType(SpriteButton, scene).find(
      button => nameOf(button.getButtonElement()) === label
    )!;
  const trails = (scene: GameLevelScene) =>
    Query.childrenByType(StepTrail, scene);

  function win(...options: Parameters<typeof play>) {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const built = play(...options);
    const { game, scene } = built;
    const old = new Set(Query.childrenByType(SpriteButton, scene));
    ui(scene).showWinMenu();
    game.step();
    const before = trails(scene).map(({ done }) => done);
    vi.advanceTimersByTime(350);
    vi.useRealTimers();
    game.step();
    const menu = ui(scene)['winMenu']!;
    return {
      ...built,
      /** How much of the trails is done, at first and a moment later */
      steps: [before, trails(scene).map(({ done }) => done)],
      texts: Query.childrenByType(Text, menu).map(({ text }) => text),
      buttons: Query.childrenByType(SpriteButton, scene)
        .filter(button => !old.has(button))
        .map(button => nameOf(button.getButtonElement())),
      focused: nameOf(document.activeElement!),
    };
  }
  const minimal = () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
  };

  it('the trail grows, and Enter goes on', () => {
    const { scene, steps, texts, buttons, focused, ...calls } = win('html', 23);
    expect(steps).toEqual([
      [3, 2],
      [3, 3],
    ]);
    expect(texts).toContain('HTML 23 DONE');
    expect(texts).toContain('7 more levels to the 3rd Map Piece');
    expect(buttons).toEqual(['Next level', 'Map']);
    expect(focused).toBe('Next level');
    click(byLabel(scene, 'Next level'));
    expect(calls.onNext).toHaveBeenCalledTimes(1);
    click(byLabel(scene, 'Map'));
    expect(calls.onMap).toHaveBeenCalledTimes(1);
  });

  it('there is one level left before the treasure', () => {
    expect(win('css', 9).texts).toContain('1 more level to the Silver Coin');
  });

  it('every tenth level has treasure and leads to the map', () => {
    const { scene, steps, texts, buttons, focused, onMap } = win('html', 30);
    expect(steps[1]).toEqual([10, 10]);
    expect(texts).toContain('You found the 3rd Map Piece!');
    expect(buttons).toEqual(['Show the map']);
    expect(focused).toBe('Show the map');
    click(byLabel(scene, 'Show the map'));
    expect(onMap).toHaveBeenCalledTimes(1);
  });

  it('an old level leads to the map, and gains nothing', () => {
    const { steps, texts, buttons, focused } = win('html', 10, true, false, 22);
    expect(steps).toEqual([[10], [10]]);
    expect(texts).toContain('You finished this one before.');
    expect(texts.join()).not.toContain('You found');
    expect(buttons).toEqual(['Map', 'Next level']);
    expect(focused).toBe('Map');
  });

  it('minimal mode has only the number, without treasure or trail', () => {
    minimal();
    const { steps, texts, buttons } = win('html', 30);
    expect(steps).toEqual([[], []]);
    expect(texts).toContain('30 of 50');
    expect(buttons).toEqual(['Next level', 'Map']);
  });

  it('minimal mode says when a mode is finished', () => {
    minimal();
    const { texts, buttons } = win('css', 50, false);
    expect(texts).toContain('All CSS levels finished!');
    expect(buttons).toEqual(['Show the map']);
  });

  it.each([
    { level: 23, finished: 22, done: 2, name: 'the next level' },
    { level: 3, finished: 22, done: 10, name: 'an old level' },
    // The treasure at the end is not found yet
    { level: 21, finished: 25, done: 5, name: 'a level a few steps back' },
  ])('$name starts with $done marks', ({ level, finished, done }) => {
    const { scene } = play('html', level, true, false, finished);
    expect(trails(scene).map(trail => trail.done)).toEqual([done]);
  });

  it.each([
    ['menu-win', 'css', 43, 42],
    ['menu-win-treasure', 'css', 50, 49],
    ['menu-win-again', 'css', 43, 50],
  ] as const)('%s is drawn as designed', async (name, mode, level, before) => {
    const { game } = win(mode, level, level < 50, true, before);
    await expectGolden(game.canvas, `game/${name}`);
  });
});

describe('GameLevelScene', () => {
  it('refuses levels that do not exist', () => {
    expect(() => new GameLevelScene('html', 51)).toThrow(
      'Level with id 51 not found'
    );
  });

  it('draws the longest HTML level in minimal mode, exactly', async () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    await expectGolden(drawFocus('html', 50), 'game/level-html');
  });

  it('draws a level without decoration in minimal mode, exactly', async () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    await expectGolden(drawFocus('html', 1), 'game/level-minimal');
  });

  it('draws a whole CSS level in minimal mode, exactly', async () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    await expectGolden(drawFocus('css', 45), 'game/level-css');
  });

  it('draws the pause menu over it', async () => {
    const paused = play('css', 41, true, true);
    paused.game.tap('Escape');
    await expectGolden(paused.game.canvas, 'game/menu-pause');
  });
});
