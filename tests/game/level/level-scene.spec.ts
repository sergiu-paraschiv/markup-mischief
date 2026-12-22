import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Query, Vector } from '@engine/core';
import { Character, HtmlPreview, SpriteButton, Tag } from '@game/entities';
import { GameMode, LevelProgressionManager } from '@game/progression';
import { AuthStateManager } from '@game/services';
import { GameLevelScene } from '@game/scenes';
import { CharacterSelectionManager } from '@game';
import { DeviceSettings } from '@game/settings';
import { PlayerTagInteraction } from '@src/game/scenes/level/PlayerTagInteraction';
import { Autopilot } from '@tests/helpers/autopilot';
import { server } from '@tests/helpers/fakeAppwrite';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';
import { seedRandom } from '@tests/helpers/random';

vi.mock('rasterizehtml', () => ({ drawHTML: vi.fn(async () => undefined) }));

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
  draw = false
) {
  const game = draw ? new Game() : new Game().withoutDrawing();
  const onExit = vi.fn();
  const onWin = vi.fn();
  LevelProgressionManager.getInstance().setMode(mode);
  const scene = game.load(
    new GameLevelScene(mode, level, onExit, onWin, hasNext),
    true
  );
  game.step(60);
  return { game, scene, onExit, onWin, pilot: new Autopilot(game, scene) };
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
    const { scene, pilot, onWin, game } = play();
    expect(pilot.won).toBe(false);
    pilot.solve(['<a>', 'text', '</a>'], 'html', [4, 2, 0], 320);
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
    expect(onWin).not.toHaveBeenCalled();
  });

  it('CSS level 1 needs both characters', () => {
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
    const { pilot, scene, game } = play();
    pilot.solve(['<a>', 'text'], 'html', [4, 2], 320);
    const last = tags(scene).find(t => t.text === '</a>')!;
    if (!pilot.won) {
      pilot.climbTo(pilot['rowAt'](last.position.y + last.height));
      pilot.walkTo(last.position.x + last.width / 2);
      game.step(20);
      game.tap(' ');
      pilot.climbTo(0);
      expect(scene['winChecker']!.isCorrect()).toBe(true);
      expect(pilot.won).toBe(false);
      game.tap(' ');
      game.step(2);
    }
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

  it('clicking the other half does the same', () => {
    const { scene } = play('css');
    const area = ui(scene)['playerSwitchButton']!;
    expect(area.size).toEqual(new Vector(320, 220));
    expect(area.position.x).toBe(384);
    click(area);
    expect(scene['activePlayer']).toBe(scene['player2']);
    expect(area.position.x).toBe(34);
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
    click(ui(scene)['solutionToggleButton']);
    game.step();
    expect(shown(scene)).toBe('<a> text </a>');
  });

  it('includes the CSS in CSS mode', () => {
    const { scene, game } = play('css');
    const preview = Query.childrenByType(HtmlPreview, scene)[0];
    expect(preview['cssContent']).toBe('a{ color: green; }');
    game.tap('Control');
    expect(preview['cssContent']).toBe(scene['winChecker']!.getCurrentCss());
  });

  it('does not flip the preview with space after clicking "Solution"', async () => {
    const { scene } = play();
    const button = ui(scene)['solutionToggleButton']!.getButtonElement();
    button.focus(); // what a click does
    button.click();
    const before = ui(scene)['showSolutionToggle'];
    await userEvent.keyboard(' ');
    expect(ui(scene)['showSolutionToggle'] !== before).toBe(false);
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
    openAndClick(built, 2);
    expect(built.onExit).toHaveBeenCalledTimes(1);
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
    expect(byLabel(scene, 'Continue')).toBeUndefined();
    // It decides about everything around the levels
    expect(byLabel(scene, 'Minimal')).toBeUndefined();
    click(byLabel(scene, 'Back'));
    expect(byLabel(scene, 'Continue')).toBeDefined();
    click(byLabel(scene, 'Settings'));
    game.tap('Escape');
    expect(byLabel(scene, 'Crabby')).toBeUndefined();
    expect(byLabel(scene, 'Continue')).toBeDefined();
    game.tap('Escape');
    expect(ui(scene).isPauseMenuShown()).toBe(false);
    // And from the settings to the menu again, not to them
    game.tap('Escape');
    expect(byLabel(scene, 'Continue')).toBeDefined();
  });

  it('crisp text shows at once, but not through the menu', () => {
    const built = play('html', 1, true, true);
    const levelName = () => ui(built.scene)['levelNameText']!.position;
    const before = levelName();
    openAndClick(built, 1);
    click(byLabel(built.scene, 'Crisp'));
    built.game.step(2);
    const texts = [...built.game.root.querySelectorAll('div')];
    const find = (label: string) => texts.find(e => e.textContent === label)!;
    expect(find('Crisp').style.clipPath).toBe('');
    expect(find('Menu')).toBeUndefined(); // that button is hidden
    expect(find('Solution')).toBeDefined();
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

  it('the win menu offers the next level, or says there is none', () => {
    const first = play();
    ui(first.scene).showWinMenu();
    const before = new Set(menuButtons(first.game));
    first.game.step();
    const [next, exit] = [...first.game.root.querySelectorAll('button')].filter(
      b => !before.has(b)
    );
    next.click();
    exit.click();
    expect(first.onWin).toHaveBeenCalledTimes(1);
    expect(first.onExit).toHaveBeenCalledTimes(1);

    const last = play('html', 50, false);
    const old = new Set(menuButtons(last.game));
    ui(last.scene).showWinMenu();
    last.game.step();
    const added = [...last.game.root.querySelectorAll('button')].filter(
      b => !old.has(b)
    );
    expect(added).toHaveLength(1);
    added[0].click();
    expect(last.onExit).toHaveBeenCalledTimes(1);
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
    expect(nameOf(document.activeElement!)).toBe('Exit');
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

describe('GameLevelScene', () => {
  it('refuses levels that do not exist', () => {
    expect(() => new GameLevelScene('html', 51)).toThrow(
      'Level with id 51 not found'
    );
  });

  it('draws a whole HTML level, exactly', async () => {
    await expectGolden(
      play('html', 1, true, true).game.canvas,
      'game/level-html'
    );
  });

  it('draws a whole CSS level, exactly', async () => {
    await expectGolden(
      play('css', 5, true, true).game.canvas,
      'game/level-css'
    );
  });

  it('draws the pause and win menus over it', async () => {
    const paused = play('html', 1, true, true);
    paused.game.tap('Escape');
    await expectGolden(paused.game.canvas, 'game/menu-pause');
    const won = play('html', 50, false, true);
    ui(won.scene).showWinMenu();
    won.game.step();
    await expectGolden(won.game.canvas, 'game/menu-win');
  });
});
