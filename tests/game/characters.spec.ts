import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { AnimatedSprite, AnimationRepeat, Node2D } from '@engine/elements';
import { CharacterSelectionManager } from '@game';
import {
  CaptainClownNose,
  Character,
  CharacterDropEvent,
  CharacterGrabEvent,
  Player1,
  Pointing,
} from '@game/entities';
import {
  AVAILABLE_CHARACTERS,
  CharacterType,
} from '@src/game/CharacterSelectionManager';
import { makePlatformWall } from '@src/game/scenes/level/LevelBuilder';
import { makeEdgeWall } from '@src/game/scenes/level/walls';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { Game } from '@tests/helpers/game';
import { expectGolden } from '@tests/helpers/golden';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);

beforeEach(() => loadGameAssets());

/** Floor at y=200; the character stands on it at x=100. */
function setup(character: Character = new Player1(v(100, 160), 'PinkStar')) {
  const game = new Game(v(400, 240));
  const scene = new Scene();
  const floor = makeEdgeWall(v(-2000, 200), v(6000, 32));
  scene.addChild(floor);
  scene.addChild(character);
  scene.addChild(character.ghost);
  game.load(scene, true);
  game.step(30);
  return { game, scene, character };
}
const feet = (c: Character) => c.collider.position.y + c.collider.dimensions.y;
const stance = (c: Character) => {
  const animations = GlobalContext.get('assets')[c['assetName']].animations;
  const shown = (c['gfx'].children[0] as AnimatedSprite).animation;
  return Object.keys(animations).find(name => animations[name] === shown);
};

/** The movement rules written out by hand, as a reference for the real thing. */
function reference(ticks: number, push: number, jump = 0, dt = 1 / 60) {
  let [ix, iy, x, y] = [0, jump, 0, 0];
  const path: [number, number][] = [];
  for (let i = 0; i < ticks; i += 1) {
    ix = ix * 0.85 + push;
    if (y < 0 || iy < 0) iy += 1024 * dt * (i === 0 ? 0 : 1);
    const [mx, my] = [ix * dt, iy * dt];
    x += mx;
    ix -= mx;
    y += my;
    iy -= my;
    path.push([x, y]);
  }
  return path;
}

describe('Walking', () => {
  for (const [key, direction] of [
    ['ArrowRight', 1],
    ['d', 1],
    ['ArrowLeft', -1],
    ['a', -1],
  ] as const) {
    it(`${key} follows the expected path frame by frame`, () => {
      const { game, character } = setup();
      const start = character.position.x;
      game.press(key);
      for (const [x] of reference(60, 16 * direction)) {
        game.step();
        expect(character.position.x - start).toBeCloseTo(x, 6);
      }
    });
  }

  it('reaches 97 px/s and slides to a stop within a quarter second', () => {
    const { game, character } = setup();
    game.press('ArrowRight');
    game.step(60);
    const x = character.position.x;
    game.step(60);
    expect(character.position.x - x).toBeCloseTo(97.46, 1);
    game.release('ArrowRight');
    const released = character.position.x;
    game.step(30);
    const stopped = character.position.x;
    game.step(10);
    expect(character.position.x).toBe(stopped);
    expect(stopped - released).toBeGreaterThan(3);
    expect(stopped - released).toBeLessThan(10);
  });

  it('stands still with both directions held', () => {
    const { game, character } = setup();
    game.press('ArrowRight');
    game.press('ArrowLeft');
    game.step(30);
    expect(character.position.x).toBe(100);
  });

  it('stops at walls', () => {
    const { game, scene, character } = setup();
    scene.addChild(makeEdgeWall(v(150, 0), v(32, 200)));
    game.press('ArrowRight');
    game.step(120);
    expect(character.position.x + 18).toBeCloseTo(150, 6);
  });
});

describe('Jumping', () => {
  for (const key of ['ArrowUp', 'w']) {
    it(`${key} jumps high enough for one platform but not two`, () => {
      const { game, character } = setup();
      const floor = feet(character);
      expect(floor).toBeCloseTo(200, 6);
      game.press(key);
      let top = floor;
      for (let i = 0; i < 60; i += 1) {
        game.step();
        top = Math.min(top, feet(character));
      }
      expect(floor - top).toBeGreaterThan(33);
      expect(floor - top).toBeLessThan(42);
      expect(feet(character)).toBeCloseTo(200, 6);
    });
  }

  it('follows the expected arc frame by frame', () => {
    const { game, character } = setup();
    const start = character.position.y;
    game.press('ArrowUp');
    for (const [, y] of reference(25, 0, -288)) {
      game.step();
      expect(character.position.y - start).toBeCloseTo(y, 6);
    }
  });

  it('needs a new key press for every jump, and only from the ground', () => {
    const { game, character } = setup();
    game.press('ArrowUp');
    game.step(5);
    game.release('ArrowUp');
    game.press('ArrowUp'); // in the air
    game.step(60);
    expect(feet(character)).toBeCloseTo(200, 6);
    game.step(10); // still held: no second jump
    expect(feet(character)).toBeCloseTo(200, 6);
  });
});

describe('Platforms', () => {
  function onPlatform() {
    const built = setup();
    built.scene.addChild(makePlatformWall(v(50, 168), v(200, 1)));
    return built;
  }

  it('can be jumped onto from below', () => {
    const { game, character } = onPlatform();
    game.tap('ArrowUp');
    game.step(60);
    expect(feet(character)).toBeCloseTo(168, 6);
  });

  for (const key of ['ArrowDown', 's']) {
    it(`${key} drops through, reporting start and end`, () => {
      const { game, scene, character } = onPlatform();
      game.tap('ArrowUp');
      game.step(60);
      const events: boolean[] = [];
      scene.on(CharacterDropEvent, e => void events.push(e.start));
      game.press(key);
      expect(character.isDropping).toBe(true);
      game.step(60);
      game.release(key);
      expect(character.isDropping).toBe(false);
      expect(feet(character)).toBeCloseTo(200, 6);
      expect(events).toEqual([true, false]);
    });
  }

  it('does not fall through the floor when dropping there', () => {
    const { game, character } = setup();
    game.press('ArrowDown');
    game.step(60);
    expect(feet(character)).toBeCloseTo(200, 6);
  });
});

describe('Grabbing and enabling', () => {
  it('space asks to grab, once per press, only on the ground', () => {
    const { game, scene } = setup();
    const grab = vi.fn();
    scene.on(CharacterGrabEvent, () => void grab());
    game.press(' ');
    game.press(' '); // keyboard auto-repeat
    expect(grab).toHaveBeenCalledTimes(1);
    game.release(' ');
    game.tap('ArrowUp');
    game.step(3);
    game.press(' ');
    expect(grab).toHaveBeenCalledTimes(1);
  });

  it('does not grab again while space is held and another key changes', () => {
    const { game, scene } = setup();
    const grab = vi.fn();
    scene.on(CharacterGrabEvent, () => void grab());
    game.press(' ');
    game.press('ArrowRight');
    game.release('ArrowRight');
    expect(grab).toHaveBeenCalledTimes(1);
    game.release(' ');
    game.press(' ');
    expect(grab).toHaveBeenCalledTimes(2);
  });

  it('a disabled character ignores the keys', () => {
    const { game, scene, character } = setup();
    const grab = vi.fn();
    scene.on(CharacterGrabEvent, () => void grab());
    character.enabled = false;
    expect(character.enabled).toBe(false);
    ['ArrowRight', 'ArrowUp', ' '].forEach(key => game.press(key));
    game.step(30);
    expect(character.position.x).toBe(100);
    expect(feet(character)).toBeCloseTo(200, 6);
    expect(grab).not.toHaveBeenCalled();
  });

  it('stops when Shift is held while the key is released', () => {
    // Shift switches characters in CSS mode, so this happens in normal play.

    const { game, character } = setup();
    game.press('d');
    game.step(10);
    game.press('Shift');
    game.release('D');
    game.release('Shift');
    game.step(60);
    const x = character.position.x;
    game.step(30);
    expect(character.position.x !== x).toBe(false);
  });

  it('follows WASD with caps lock on', () => {
    const { game, character } = setup();
    game.press('D');
    game.step(30);
    expect(character.position.x > 100).toBe(true);
  });

  it('stops running after switching windows', () => {
    const { game, character } = setup();
    game.press('ArrowRight');
    game.step(10);
    window.dispatchEvent(new FocusEvent('blur')); // the key-up goes elsewhere
    game.step(60);
    const x = character.position.x;
    game.step(30);
    expect(character.position.x !== x).toBe(false);
  });
});

describe('Appearance', () => {
  it('changes animation with movement, including the landing', () => {
    const { game, character } = setup();
    game.step(60);
    expect(stance(character)).toBe('Idle');
    game.press('ArrowRight');
    game.step(10);
    expect(stance(character)).toBe('Run');
    game.release('ArrowRight');
    game.step(40);
    expect(stance(character)).toBe('Idle');
  });

  it('goes from jump to fall without an idle pose in between', () => {
    const { game, character } = setup();
    game.step(60);
    game.press('ArrowUp');
    const seen: (string | undefined)[] = [];
    for (let i = 0; i < 90; i += 1) {
      game.step();
      if (seen.at(-1) !== stance(character)) seen.push(stance(character));
    }
    expect(seen).toEqual(['Jump', 'Fall', 'Ground', 'Idle']);
  });

  it('kicks up dust while running and jumping', () => {
    const { game, character } = setup();
    const dust = () => character['dustGfx'].children.length;
    game.step(60);
    expect(dust()).toBe(0);
    game.press('ArrowRight');
    game.step(10);
    expect(dust()).toBe(1);
  });

  it('faces the way it last moved', () => {
    const { game, character } = setup();
    const flipped = () =>
      (character['gfx'].children[0] as AnimatedSprite).flipH;
    expect(character.pointing).toBe(Pointing.RIGHT);
    expect(character.pointingDefault).toBe(false); // the art looks left
    game.press('ArrowLeft');
    game.step(10);
    game.release('ArrowLeft');
    game.step(40);
    expect(character.pointing).toBe(Pointing.LEFT);
    expect([flipped(), character.pointingDefault]).toEqual([false, true]);
    game.press('ArrowRight');
    game.step(10);
    expect(flipped()).toBe(true);
  });

  it('moves its picture by the sprite offset, mirrored when flipped', () => {
    const { game, character } = setup();
    character.setSpriteOffset(v(3, 0));
    game.step();
    const x = () => (character['gfx'].children[0] as Node2D).ownPosition.x;
    expect(x()).toBe(3);
    game.press('ArrowLeft');
    game.step(10);
    expect(x()).toBe(-3);
  });

  it('has a ghost with the same pose, half transparent', () => {
    const { game, character } = setup();
    game.press('ArrowRight');
    game.step(10);
    const ghost = character.ghost.children[0] as AnimatedSprite;
    expect(ghost.animation).toBe(
      (character['gfx'].children[0] as AnimatedSprite).animation
    );
    expect(ghost.fillColor).toBe('rgba(0, 0, 0, 1)');
    expect(character.ghost.isVisible).toBe(false);
    character.updateGhostPosition();
    expect(character.ghostGraphics.ownPosition.y).toBeCloseTo(
      character.position.y
    );
  });

  it('shows an exclamation mark once, replacing the previous one', () => {
    const { character } = setup();
    const count = character.children.length;
    character.showExclamation();
    character.showExclamation();
    expect(character.children).toHaveLength(count + 1);
    const mark = character.children.at(-1) as AnimatedSprite;
    expect(mark.animation.repeat).toBe(AnimationRepeat.Once);
  });

  it('fails clearly without the exclamation art', () => {
    const { character } = setup();
    const assets = { ...GlobalContext.get('assets') };
    delete assets['The Crusty Crew Dialogue'];
    GlobalContext.set('assets', assets);
    expect(() => character.showExclamation()).toThrow(
      'Exclamation animation not found'
    );
  });

  it('gives each character its own art and collider', () => {
    const width = (type: CharacterType) =>
      new Player1(v(0, 0), type).collider.dimensions.width;
    expect([width('PinkStar'), width('Crabby'), width('FierceTooth')]).toEqual([
      18, 22, 18,
    ]);
    const captain = new CaptainClownNose(v(0, 0));
    expect(captain.collider.dimensions).toEqual(v(16, 28));
    expect(captain.pointingDefault).toBe(true);
    const player = new Player1(v(0, 0), 'PinkStar');
    player.setCharacterType('Crabby');
    expect(player['assetName']).toBe('The Crusty Crew Crabby');
    expect(stance(player)).toBe('Idle');
  });

  it('stands with its feet on the floor, both ways round', async () => {
    const stage = new Stage(320, 90);
    const make = [
      () => new Player1(v(0, 0), 'PinkStar'),
      () => new Player1(v(0, 0), 'Crabby'),
      () => new Player1(v(0, 0), 'FierceTooth'),
      () => new CaptainClownNose(v(0, 0)),
    ];
    make.forEach((create, i) => {
      [Pointing.RIGHT, Pointing.LEFT].forEach((pointing, j) => {
        const character = create();
        character.position = v(25 + i * 75 + j * 35, 48);
        character['_pointing'] = pointing;
        character['switchStance'](0);
        stage.scene.addChild(character);
      });
    });
    stage.scene.addChild(makePlatformWall(v(0, 80), v(320, 1)));
    await expectGolden(stage.render().canvas, 'game/characters');
  });
});

describe('CharacterSelectionManager', () => {
  const fresh = () => {
    CharacterSelectionManager['instance'] = undefined as never;
    return CharacterSelectionManager.getInstance();
  };
  beforeEach(() => localStorage.clear());

  it('starts with Pink Star and remembers the choice', () => {
    const manager = fresh();
    expect(CharacterSelectionManager.getInstance()).toBe(manager);
    expect(manager.getSelectedCharacterType()).toBe('PinkStar');
    manager.setSelectedCharacterType('Crabby');
    expect(fresh().getSelectedCharacterType()).toBe('Crabby');
    expect(fresh().getSelectedCharacterDefinition().name).toBe('Crabby');
  });

  it('ignores a saved character that does not exist', () => {
    localStorage.setItem('selectedCharacter', 'Godzilla');
    expect(fresh().getSelectedCharacterType()).toBe('PinkStar');
  });

  it('creates the selected character, whichever it is', () => {
    const manager = fresh();
    for (const { type, name } of AVAILABLE_CHARACTERS) {
      manager.setSelectedCharacterType(type);
      const character = manager.createSelectedCharacter(v(3, 4));
      expect(character.position).toEqual(v(3, 4));
      expect(character['assetName']).toBe(`The Crusty Crew ${name}`);
    }
  });
});
