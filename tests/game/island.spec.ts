import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Vector, type Scene } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite, SpriteMash } from '@engine/elements';
import type { AssetsMap, Texture } from '@engine/loaders';
import { TickEvent } from '@engine/renderer';
import { CharacterSelectionManager } from '@game';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import {
  GameLevelScene,
  GameMenus,
  SignScene,
  StoryScene,
  type MenuScene,
} from '@game/scenes';
import { AuthStateManager, SettingsService } from '@game/services';
import { DeviceSettings } from '@game/settings';
import { Balloon, Ribbon } from '@gui';
import { CAPTAIN_LINES } from '@src/game/scenes/menu/captainLines';
import { Island, SLOWEST_FPS, SpeedCheck } from '@src/game/scenes/menu/island';
import Captain, {
  LONGEST_WALK_MS,
  type WaitingPlace,
} from '@src/game/scenes/menu/island/Captain';
import { createShelves } from '@src/game/scenes/menu/island/shelves';
import Sky, { COLORS, HORIZON } from '@src/game/scenes/menu/island/Sky';
import {
  createScenery,
  GROUND,
  HATCH_X,
  HILL_X,
} from '@src/game/scenes/menu/island/scenery';
import { APPWRITE_CONFIG } from '@src/game/services/appwrite/AppwriteConfig';
import { server } from '@tests/helpers/fakeAppwrite';
import { FRAME } from '@tests/helpers/frameClock';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';
import { readRGBA } from '@tests/helpers/pixels';

vi.mock('rasterizehtml', () => ({
  drawHTML: vi.fn(async () => ({ image: new Image(), errors: [] })),
}));

const PLAYER = { email: 'player@example.test', password: 'password' };
/** More than the view needs to another place, in frames */
const WHOLE_WAY = 50;
/** More than the captain needs */
const WHOLE_WALK = 80;

const forget = () => {
  DeviceSettings['instance'] = undefined;
  CharacterSelectionManager['instance'] = undefined as never;
  LevelProgressionManager['instance'] = undefined as never;
  SettingsService.clearCache();
  AuthStateManager['_isInitialized'] = false;
};

beforeEach(async () => {
  localStorage.clear();
  forget();
  await loadGameAssets();
  server.reset();
  server.users.push({ $id: 'u1', name: '', ...PLAYER });
  server.collections[APPWRITE_CONFIG.collections.levelProgression] = [
    {
      $id: 'html22',
      mode: 'html',
      level: 22,
      userEmail: PLAYER.email,
      isLatestRun: true,
    },
  ];
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(async () => {
  await AuthStateManager.logout();
  localStorage.clear();
  forget();
});

const DEVICES = {
  computer: undefined,
  sideways: [844, 390],
  upright: [390, 664],
};
function useDevice(device: keyof typeof DEVICES) {
  const size = DEVICES[device];
  GlobalContext.set('deviceInfo', { isMobile: size !== undefined });
  if (size) {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(size[0]);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(size[1]);
  }
}

const wantNoMotion = () =>
  vi
    .spyOn(window, 'matchMedia')
    .mockReturnValue({ matches: true } as MediaQueryList);

/** @param extraWidth What a wide screen shows besides the focus, in pixels */
async function start(isLoggedIn = true, extraWidth = 0) {
  if (isLoggedIn) {
    await AuthStateManager.login(PLAYER.email, PLAYER.password);
    AuthStateManager['_isInitialized'] = false;
  }
  const game = new Game();
  let scene!: MenuScene;
  const menus = new GameMenus((next: Scene, physics) => {
    scene = game.load(next as MenuScene, physics);
    // What the app does: only new scenes are fitted to the screen
    const { x, y, width, height } = scene.focus ?? {
      x: 0,
      y: 0,
      width: 768,
      height: 512,
    };
    game.renderer.setViewport(
      new Vector(width, height),
      new Vector(Math.floor(x), Math.floor(y))
    );
    if (scene instanceof SignScene) {
      scene.visibleArea = {
        x: x - extraWidth / 2,
        y,
        width: width + extraWidth,
        height,
      };
    }
    game.step(2);
  });
  await menus.start();

  const buttons = () => [...game.root.querySelectorAll('button')];
  const names = () => buttons().map(nameOf);
  return {
    game,
    menus,
    names,
    get scene() {
      return scene;
    },
    get island() {
      return Query.childrenByType(Island, scene)[0] as Island | undefined;
    },
    find: (label: string) => buttons().find(b => nameOf(b) === label)!,
    /** Opens another menu, which has a button that the old one did not have */
    async open(label: string, newButton: string) {
      buttons()
        .find(b => nameOf(b) === label)!
        .click();
      await vi.waitFor(() => expect(names()).toContain(newButton));
    },
    arrive: () => game.step(WHOLE_WALK),
  };
}
type Page = Awaited<ReturnType<typeof start>>;

const cameraOf = (page: Page) => page.island!['camera']!;
const captainOf = (page: Page) => page.island!['captain']!;
const balloonOf = (page: Page) =>
  Query.childrenByType(Balloon, page.island!)[0] as Balloon | undefined;
const wordsOf = (page: Page) => balloonOf(page)?.lines.join(' ');
const pressAt = (page: Page, x: number, y: number) => {
  // The part of the scene that is at the left top of the canvas
  const { focus } = page.scene;
  const canvas = page.game.canvas.getBoundingClientRect();
  page.game.canvas.dispatchEvent(
    new MouseEvent('mousedown', {
      button: 0,
      bubbles: true,
      clientX: canvas.left + x - Math.floor(focus.x),
      clientY: canvas.top + y - Math.floor(focus.y),
    })
  );
  page.game.step(2);
};
async function expectPicture(page: Page, name: string) {
  // Buttons get the focus a moment later, and that can be seen
  await new Promise(resolve => setTimeout(resolve, 150));
  page.arrive();
  await expectGolden(page.game.canvas, `game/island-${name}`);
}

const OPEN = {
  settings: ['Settings', 'Minimal'],
  profile: ['Profile', 'Reset HTML'],
  map: ['Map', 'Level 23, next'],
} as const;

describe('The island behind the menus', () => {
  it.each(['computer', 'sideways', 'upright'] as const)(
    'has a place for every menu on this screen: %s',
    async device => {
      useDevice(device);
      const page = await start(false);
      await expectPicture(page, `${device}-login`);
      const size = [page.scene.focus.width, page.scene.focus.height];

      await AuthStateManager.login(PLAYER.email, PLAYER.password);
      const inside = await start();
      await expectPicture(inside, `${device}-main`);
      for (const [name, [label, button]] of Object.entries(OPEN)) {
        await inside.open(label, button);
        // If one was bigger, the pixels would change their size on the way
        const { width, height } = inside.scene.focus;
        expect([name, width, height]).toEqual([name, ...size]);
        await expectPicture(inside, `${device}-${name}`);
        await inside.open('Back', 'Profile');
      }
    }
  );

  it.each(['computer', 'sideways', 'upright'] as const)(
    'shows every sign completely: %s',
    async device => {
      useDevice(device);
      const page = await start();
      const check = () => {
        const { x, y, width, height } = page.scene.focus;
        const sign = page.island!['sign']!;
        const place = sign.ownPosition;
        expect(place.x).toBeGreaterThanOrEqual(x);
        expect(place.y).toBeGreaterThanOrEqual(y);
        expect(place.x + sign.width).toBeLessThanOrEqual(x + width);
        expect(place.y + sign.height).toBeLessThanOrEqual(y + height);
      };
      check();
      for (const [label, button] of Object.values(OPEN)) {
        await page.open(label, button);
        check();
        await page.open('Back', 'Profile');
      }
    }
  );

  it('is not there in minimal mode', async () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    const page = await start();
    expect(page.island).toBeUndefined();
  });

  it('comes and goes with the choice in the settings', async () => {
    const page = await start();
    await page.open('Settings', 'Minimal');
    page.find('Minimal').click();
    page.game.step(2);
    expect(page.island).toBeUndefined();
    page.find('Story').click();
    page.game.step(2);
    expect(page.island).toBeDefined();
    // The keyboard stays where it was
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(page.find('Story'))
    );
  });

  it('is left for a level, and there again afterwards', async () => {
    const page = await start();
    const start0 = cameraOf(page);
    page.find('Continue - HTML level 23').click();
    page.game.step(2);
    expect(page.island).toBeUndefined();
    page.game.tap('Escape');
    page.find('Exit').click();
    await vi.waitFor(() => expect(page.names()).toContain('Profile'));
    // There is nothing to come from, so the view does not move
    expect(page.island!['glide']).toBeUndefined();
    expect(cameraOf(page)).toEqual(start0);
  });
});

describe('The scenery', () => {
  const getAsset = (name: string) =>
    GlobalContext.get<AssetsMap>('assets')[name];
  /** The places of all pixels that can be seen */
  const pixelsOf = (sprite: Node2D, texture: Texture) => {
    const { x, y } = sprite.ownPosition;
    const { width } = texture;
    const rgba = readRGBA(texture.toCanvas());
    return Array.from({ length: rgba.length / 4 }, (_, i) => i)
      .filter(i => rgba[i * 4 + 3] > 0)
      .map(i => `${x + (i % width)},${y + Math.floor(i / width)}`);
  };
  /** Without merging what stands still */
  const takeApart = () => {
    vi.spyOn(SpriteMash.prototype, 'mergeStaticSprites').mockReturnThis();
    const { scenery } = createScenery('computer');
    return {
      still: Query.childrenByType(Sprite, scenery),
      moving: Query.childrenByType(AnimatedSprite, scenery),
    };
  };

  it('has no sea on top of the palms and the rock', () => {
    const { tilemaps } = getAsset('Palm Tree Island');
    const solid = new Set(
      ['Palm Trees Front', 'Palm Trees Back', 'Terrain'].flatMap(name => [
        ...tilemaps[name].values(),
      ])
    );
    const { animations } = getAsset('Palm Tree Island Water Reflect');
    const glitter = Object.values(animations).map(({ frames }) => frames);
    const { still, moving } = takeApart();
    const covered = new Set(
      still
        .filter(sprite => solid.has(sprite.texture))
        .flatMap(sprite => pixelsOf(sprite, sprite.texture))
    );
    const water = moving
      .filter(sprite => glitter.includes(sprite['_animation'].frames))
      .flatMap(sprite =>
        sprite['_animation'].frames.flatMap(({ texture }) =>
          pixelsOf(sprite, texture)
        )
      );
    expect(water.length).toBeGreaterThan(100);
    expect(water.filter(pixel => covered.has(pixel))).toEqual([]);
  });

  it('has light that starts exactly at the windows', () => {
    const { animations } = getAsset('Pirate Ship Decorations');
    const { moving } = takeApart();
    const find = (name: string) =>
      moving.filter(sprite => sprite['_animation'] === animations[name]);
    const windows = find('Window');
    const lights = find('Window Light');
    expect(windows).toHaveLength(3);
    // The middle of the glass, and of the round end of the light
    expect(lights.map(l => l.ownPosition.add(new Vector(77.5, 18.5)))).toEqual(
      windows.map(w => w.ownPosition.add(new Vector(48.5, 35.5)))
    );
  });
});

describe('The way to another menu', () => {
  it('starts slowly, goes there, and stops', async () => {
    const page = await start();
    page.arrive();
    const from = cameraOf(page).x;
    await page.open(...OPEN.map);
    const way = [cameraOf(page).x];
    for (let i = 0; i < WHOLE_WAY; i += 1) {
      page.game.step();
      way.push(cameraOf(page).x);
    }
    const to = way[way.length - 1];
    expect(way[0]).toBeLessThan(from + 5);
    expect(to).toBeGreaterThan(from + 200);
    expect([...way].sort((a, b) => a - b)).toEqual(way);
    const steps = way.slice(1).map((x, i) => x - way[i]);
    expect(Math.max(...steps)).toBeLessThan(((to - from) / WHOLE_WAY) * 3);
    expect(page.island!.translation).toEqual(new Vector());
    const { x, width } = page.scene.focus;
    expect(to).toBe(x + width / 2);
  });

  it('can use the new menu at once, and the old one not at all', async () => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.settings);
    expect(page.island!['leavingSign']).toBeDefined();
    expect(page.names()).not.toContain('Map');
    // Both signs stand on their posts
    const { leavingPosts, posts } = page.island as unknown as Record<
      string,
      Node2D
    >;
    for (const each of [leavingPosts, posts]) {
      expect(each.parent).toBe(page.island);
      expect(each.children.length).toBeGreaterThan(0);
    }
    expect(leavingPosts).not.toBe(posts);
    // Half way, back again
    page.game.step(10);
    const { y } = cameraOf(page);
    await page.open('Back', 'Map');
    // It turns around where it is
    expect(Math.abs(cameraOf(page).y - y)).toBeLessThan(20);
    page.arrive();
    expect(page.island!['leavingSign']).toBeUndefined();
    expect(leavingPosts.parent).toBeUndefined();
  });

  it('gives keys only to the new menu', async () => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.map);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(page.find('Level 23, next'))
    );
    page.game.tap('ArrowLeft');
    expect(page.names()).toContain(nameOf(document.activeElement!));
  });

  it('is a jump for those who do not like motion', async () => {
    wantNoMotion();
    const page = await start();
    const from = cameraOf(page);
    await page.open(...OPEN.map);
    expect(page.island!['glide']).toBeUndefined();
    expect(page.island!['leavingSign']).toBeUndefined();
    expect(cameraOf(page).x).not.toBe(from.x);
    expect(captainOf(page).isWalking).toBe(false);
    expect(captainOf(page).ownPosition.y).toBe(GROUND.hill);
  });

  it('closes the old sign at once if its words are page elements', async () => {
    DeviceSettings.getInstance().font = 'crisp';
    const page = await start();
    page.arrive();
    await page.open(...OPEN.settings);
    expect(page.island!['glide']).toBeDefined();
    expect(page.island!['leavingSign']).toBeUndefined();
    // Names on closed signs are part of a picture and must be in it
    const [ribbon] = Query.childrenByType(Ribbon, page.island!['closedSigns']);
    expect(ribbon).toBeDefined();
    const outside = [...page.game.root.querySelectorAll('div')].filter(
      ({ textContent }) => /^(LOGIN|MAP|PROFILE)$/.test(textContent ?? '')
    );
    expect(outside).toEqual([]);
  });

  it('stays at a sign that grows, and keeps its title in view', async () => {
    const page = await start(false);
    page.arrive();
    const { focus } = page.scene;
    const sign = page.island!['sign']!;
    const bottom = sign.ownPosition.y + sign.height;
    page.find('Login').click(); // Without email and password
    await vi.waitFor(() => {
      page.game.step();
      expect(sign.ownPosition.y + sign.height).toBe(bottom);
      expect(sign.height).toBeGreaterThan(210);
    });
    // The captain does not go anywhere
    page.game.step(10);
    expect(captainOf(page).isWalking).toBe(false);
    page.arrive();
    expect(sign.position.y).toBeGreaterThanOrEqual(focus.y);
    expect(page.scene.focus).toEqual(focus);
  });
});

describe('A sign that grows while the view is on its way', () => {
  it('does not start the way again', async () => {
    const page = await start(false);
    page.arrive();
    await page.open(...OPEN.settings);
    page.arrive();
    await page.open('Back', 'Login');
    page.game.step(30);
    const sign = page.island!['sign']!;
    const { height } = sign;
    page.find('Login').click();
    await vi.waitFor(() => expect(sign.height).toBeGreaterThan(height));
    const { glide } = page.island as unknown as Record<string, object>;
    expect(glide).toBeDefined();
    page.game.step(2);
    expect(page.island!['glide']).toBe(glide);
    page.arrive();
    expect(page.island!.translation.y).not.toBe(0);
    expect(cameraOf(page)).toEqual(page.island!['target']);
  });
});

describe('The captain', () => {
  const PLACES: Record<string, WaitingPlace> = {
    jetty: { ground: 'beach', x: 442, isLookingLeft: true },
    beach: { ground: 'beach', x: 922, isLookingLeft: true },
    hill: { ground: 'hill', x: 1128, isLookingLeft: false },
    settings: { ground: 'hold', x: 922, isLookingLeft: true },
    profile: { ground: 'hold', x: 1128, isLookingLeft: false },
  };
  const names = Object.keys(PLACES);
  const pairs = names.flatMap(from =>
    names.filter(to => to !== from).map(to => ({ from, to }))
  );
  const HALF_BODY = 11;
  /** One frame to start, one that is not needed completely, and rounding */
  const LONGEST = LONGEST_WALK_MS + 2 * FRAME + 0.01;

  /** Walks alone, and checks on every frame that nothing impossible happens */
  function createWalk(from: string) {
    const captain = new Captain(PLACES[from]);
    let now = 1000;
    const problems = new Set<string>();
    const tick = () => {
      const before = captain.ownPosition;
      now += FRAME;
      captain.dispatchEvent(new TickEvent(now));
      const { x, y } = captain.ownPosition;
      if (!Number.isInteger(x) || !Number.isInteger(y)) {
        problems.add(`is at ${x}, ${y}`);
      }
      if (Math.hypot(x - before.x, y - before.y) > 60) {
        problems.add(`is suddenly at ${x}, ${y}`);
      }
      const isAtHill = y > GROUND.hill && y <= GROUND.beach;
      if (isAtHill && x + HALF_BODY > HILL_X) {
        problems.add(`is in the hill at ${x}, ${y}`);
      }
      if (y > GROUND.beach && y < GROUND.hold && x !== HATCH_X) {
        problems.add(`is next to the hatch at ${x}, ${y}`);
      }
      return captain.ownPosition;
    };
    const walk = (frames = Infinity) => {
      let count = 0;
      while (captain.isWalking && count < frames) {
        tick();
        count += 1;
        if (count > 1000) throw new Error('He never arrives');
      }
      return count * FRAME;
    };
    const walkUntil = (isDone: () => boolean) => {
      while (!isDone()) {
        if (!captain.isWalking) throw new Error('He is there already');
        tick();
      }
    };
    const expectAt = (name: string) => {
      const { ground, x, isLookingLeft } = PLACES[name];
      expect(captain.ownPosition).toEqual(
        new Vector(x, GROUND[ground as 'hold'])
      );
      expect(captain['isLookingLeft']).toBe(isLookingLeft);
      expect(captain['stance']).toBe('Idle');
      expect([...problems]).toEqual([]);
    };
    return { captain, tick, walk, walkUntil, expectAt };
  }

  it.each(pairs)('walks from $from to $to', ({ from, to }) => {
    const { captain, walk, expectAt } = createWalk(from);
    captain.walkTo(PLACES[to]);
    expect(captain.isWalking).toBe(true);
    expect(walk()).toBeLessThan(LONGEST);
    expectAt(to);
  });

  it.each(pairs)(
    'can turn around anywhere between $from and $to',
    ({ from, to }) => {
      for (const next of names) {
        for (let frames = 0; frames < 70; frames += 3) {
          const { captain, walk, expectAt } = createWalk(from);
          captain.walkTo(PLACES[to]);
          walk(frames);
          captain.walkTo(PLACES[next]);
          expect(walk()).toBeLessThan(LONGEST);
          expectAt(next);
        }
      }
    }
  );

  it('turns around on a plank instead of climbing on', () => {
    const { captain, tick, walkUntil, expectAt } = createWalk('settings');
    captain.walkTo(PLACES.beach);
    walkUntil(() => captain.ownPosition.y < GROUND.hold);
    captain.walkTo(PLACES.settings);
    let highest = GROUND.hold;
    while (captain.isWalking) highest = Math.min(highest, tick().y);
    // Only a bit higher than the first plank
    expect(highest).toBeGreaterThan(GROUND.hold - 200);
    expectAt('settings');
  });

  it('does not start again when he is sent to the same place twice', () => {
    const { captain, walk, expectAt } = createWalk('beach');
    captain.walkTo(PLACES.settings);
    const first = walk(20);
    captain.walkTo({ ...PLACES.settings });
    expect(first + walk()).toBeLessThan(LONGEST);
    expectAt('settings');
  });

  it('runs with moving legs and dust, and looks where he goes', () => {
    const { captain, tick, walkUntil } = createWalk('beach');
    captain.walkTo(PLACES.settings);
    tick();
    tick();
    const sprites = () =>
      Query.childrenByType(AnimatedSprite, captain).map(sprite => ({
        flipH: sprite.flipH,
        speed: sprite.animationSpeed,
      }));
    expect(captain['stance']).toBe('Run');
    expect(sprites()).toHaveLength(2);
    expect(sprites().every(({ flipH }) => !flipH)).toBe(true);
    expect(sprites()[0].speed).toBeGreaterThan(2);

    walkUntil(() => captain['stance'] === 'Fall');
    walkUntil(() => captain['stance'] === 'Run');
    // Back to the left, away from the dust where he landed
    expect(sprites()).toHaveLength(3);
    const dust = captain['dust'];
    const place = captain.ownPosition.add(dust.ownPosition);
    expect(place).toEqual(new Vector(HATCH_X, GROUND.hold));
    tick();
    expect(captain.ownPosition.x).toBeLessThan(HATCH_X);
    expect(captain.ownPosition.add(dust.ownPosition)).toEqual(place);
    expect(captain['isLookingLeft']).toBe(true);
    for (let i = 0; i < 40; i += 1) tick();
    expect(dust.children).toEqual([]);
  });

  it.each(['computer', 'sideways', 'upright'] as const)(
    'can be seen when he drops into the ship and lands: %s',
    async device => {
      useDevice(device);
      const page = await start();
      page.arrive();
      await page.open(...OPEN.settings);
      const { width, height } = page.island!['view'];
      const seen: boolean[] = [];
      const captain = captainOf(page);
      while (captain.isWalking) {
        page.game.step();
        if (captain['stance'] !== 'Fall') continue;
        const { x, y } = captain.ownPosition.sub(cameraOf(page));
        seen.push(
          Math.abs(x) <= width / 2 && y >= -height / 2 && y - 28 <= height / 2
        );
      }
      expect(seen.length).toBeGreaterThan(15);
      expect(seen.slice(0, 3)).toEqual([true, true, true]);
      if (device !== 'upright') {
        // Until he is behind the edge of a view that is there already
        expect(seen.filter(Boolean).length / seen.length).toBeGreaterThan(0.6);
      }
    }
  );

  it('is on his way while the new menu already works', async () => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.settings);
    page.game.step(12);
    expect(captainOf(page).isWalking).toBe(true);
    await expectGolden(page.game.canvas, 'game/island-walk');
    // He turns around when somebody goes back
    const { x } = captainOf(page).ownPosition;
    await page.open('Back', 'Map');
    page.game.step(2);
    expect(Math.abs(captainOf(page).ownPosition.x - x)).toBeLessThan(40);
    page.arrive();
    expect(captainOf(page).ownPosition).toEqual(new Vector(922, GROUND.beach));
  });

  it.each(['ArrowDown', 'Tab', 'x'])('is there at once after %s', async key => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.map);
    page.game.step(5);
    page.game.press(key);
    expect(captainOf(page).isWalking).toBe(false);
    expect(page.island!['glide']).toBeUndefined();
    expect(cameraOf(page)).toEqual(page.island!['target']);
    expect(captainOf(page).ownPosition.y).toBe(GROUND.hill);
  });

  it.each(['Enter', ' '])('walks on after "%s"', async key => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.map);
    page.game.step(5);
    page.game.press(key);
    expect(captainOf(page).isWalking).toBe(true);
    expect(page.island!['glide']).toBeDefined();
  });

  it('turns around where he is after Escape', async () => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.map);
    page.game.step(8);
    const { x } = captainOf(page).ownPosition;
    page.game.press('Escape');
    await vi.waitFor(() => expect(page.names()).toContain('Profile'));
    expect(captainOf(page).isWalking).toBe(true);
    expect(Math.abs(captainOf(page).ownPosition.x - x)).toBeLessThan(40);
  });

  it('does not walk after a level', async () => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.map);
    page.arrive();
    page.find('Level 23, next').click();
    page.game.step(2);
    page.game.tap('Escape');
    page.find('Exit').click();
    await vi.waitFor(() => expect(page.names()).toContain('Level 23, next'));
    expect(captainOf(page).isWalking).toBe(false);
    page.game.tap('Escape');
    await vi.waitFor(() => expect(page.names()).toContain('Profile'));
    expect(captainOf(page).isWalking).toBe(true);
  });
});

describe('What the captain says', () => {
  /** A window of 1366 x 768 */
  const WIDE = 80;

  it('comes when he has arrived, and goes when he leaves', async () => {
    const page = await start(true, WIDE);
    expect(wordsOf(page)).toBe('Where to?');
    page.arrive();
    await page.open(...OPEN.settings);
    expect(balloonOf(page)).toBeUndefined();
    while (captainOf(page).isWalking) {
      expect(balloonOf(page)).toBeUndefined();
      page.game.step();
    }
    page.game.step(2);
    expect(wordsOf(page)).toBe('Mind your head!');
    // The view was there first
    expect(page.island!['glide']).toBeUndefined();
  });

  it('fits to the menu', async () => {
    const page = await start(false, WIDE);
    expect(wordsOf(page)).toBe('Ahoy! Who are you?');
    const { scene } = page;
    page.find('Register').click();
    await vi.waitFor(() => expect(page.scene).not.toBe(scene));
    page.arrive();
    expect(wordsOf(page)).toBe('Welcome aboard!');

    await AuthStateManager.login(PLAYER.email, PLAYER.password);
    const inside = await start(true, WIDE);
    await inside.open(...OPEN.map);
    inside.arrive();
    expect(wordsOf(inside)).toBe('Follow the coin!');
    await inside.open('Back', 'Profile');
    await inside.open(...OPEN.profile);
    inside.arrive();
    expect(wordsOf(inside)).toBe('Look how far you got!');
    await inside.open('Reset HTML', 'Cancel');
    // He is there already, so he says it at once
    inside.game.step(2);
    expect(wordsOf(inside)).toBe('Are you sure?');
  });

  it('is the same balloon while he has nothing new to say', async () => {
    const page = await start(true, WIDE);
    await page.open(...OPEN.map);
    page.arrive();
    page.find('CSS 0/50').click();
    await vi.waitFor(() => expect(page.names()).toContain('Level 1, next'));
    page.game.step(2);
    expect(wordsOf(page)).toBe('Follow the coin!');
    expect(Query.childrenByType(Balloon, page.island!)).toHaveLength(1);
  });

  it('is something else when the levels are closed or finished', async () => {
    vi.spyOn(SettingsService, 'isPlayEnabled').mockResolvedValue(false);
    expect(wordsOf(await start(true, WIDE))).toBe('No wind today.');
    vi.mocked(SettingsService.isPlayEnabled).mockResolvedValue(true);
    forget();
    vi.spyOn(
      LevelProgressionManager.prototype,
      'getCurrentLevelForMode'
    ).mockReturnValue(51);
    const page = await start(true, WIDE);
    expect(wordsOf(page)).toBe('You did it!');
  });

  it('never covers a sign or leaves the screen', async () => {
    const page = await start(true);
    page.arrive();
    const island = page.island!;
    const problems: string[] = [];
    const spoken = new Set<string>();
    for (const [label, button] of [undefined, ...Object.values(OPEN)].map(
      open => open ?? []
    )) {
      if (label) {
        await page.open(label, button!);
        page.arrive();
      }
      const { x, y, width, height } = page.scene.focus;
      const sign = island['sign']!;
      const signLeft = sign.position.x;
      for (const line of Object.values(CAPTAIN_LINES)) {
        for (let extra = 0; extra < 500; extra += 7) {
          island['line'] = line;
          const left = x - extra / 2;
          const right = left + width + extra;
          island.visibleArea = { x: left, y, width: right - left, height };
          page.game.step();
          const balloon = balloonOf(page);
          if (!balloon) continue;
          spoken.add(`${line} ${extra >= 77}`);
          const start = balloon.position.x;
          const end = start + balloon.width;
          const isOnSign = end > signLeft && start < signLeft + sign.width;
          if (isOnSign || start < left || end > right) {
            problems.push(`${label} ${line} ${extra}`);
          }
          const hat = captainOf(page).position.y - 28;
          if (balloon.position.y + balloon.height > hat) {
            problems.push(`${label} covers his hat`);
          }
        }
      }
      if (label) await page.open('Back', 'Profile');
    }
    expect(problems).toEqual([]);
    for (const line of Object.values(CAPTAIN_LINES)) {
      expect(spoken).toContain(`${line} true`);
    }
  });

  it('has enough space in a usual window, next to every sign', async () => {
    const page = await start(true, WIDE);
    page.arrive();
    expect(balloonOf(page)).toBeDefined();
    for (const [label, button] of Object.values(OPEN)) {
      await page.open(label, button);
      page.arrive();
      expect([label, balloonOf(page) !== undefined]).toEqual([label, true]);
      await page.open('Back', 'Profile');
    }
    page.arrive();
    await expectGolden(page.game.canvas, 'game/island-balloon');
  });

  it('is left out where there is no space', async () => {
    const page = await start(true);
    await page.open(...OPEN.map);
    page.arrive();
    expect(balloonOf(page)).toBeUndefined();
    // The window gets bigger
    const { x, y, width, height } = page.scene.focus;
    page.scene.visibleArea = { x: x - 60, y, width: width + 120, height };
    page.game.step(2);
    expect(wordsOf(page)).toBe('Follow the coin!');
  });

  it.each(['sideways', 'upright'] as const)(
    'is left out on phones: %s',
    async device => {
      useDevice(device);
      const page = await start(true, 200);
      page.arrive();
      expect(balloonOf(page)).toBeUndefined();
    }
  );

  it('ends with the island on a slow computer', async () => {
    const page = await start(true, WIDE);
    expect(balloonOf(page)).toBeDefined();
    page.game.step(60, 100);
    expect(balloonOf(page)).toBeUndefined();
  });

  it('is there again after a level', async () => {
    const page = await start(true, WIDE);
    page.find('Continue - HTML level 23').click();
    page.game.step(2);
    page.game.tap('Escape');
    page.find('Exit').click();
    await vi.waitFor(() => expect(page.names()).toContain('Profile'));
    page.game.step(2);
    expect(wordsOf(page)).toBe('Where to?');
  });
});

describe('The shelves with treasure', () => {
  /** Found pieces have their colours, the others are shadows */
  const lookAt = (shelves: Node2D) => {
    const pieces = Query.childrenByType(Sprite, shelves).filter(
      ({ parent, height }) => height > 10 && parent === shelves.children[0]
    );
    expect(pieces).toHaveLength(10);
    const isFound = pieces.map(({ fillColor }) => !fillColor);
    const count = (from: number) => {
      const row = isFound.slice(from, from + 5);
      const found = row.filter(Boolean).length;
      // From the left, without gaps
      expect(row).toEqual(row.map((_, i) => i < found));
      return found;
    };
    return { html: count(0), css: count(5) };
  };
  const shelvesOf = (page: Page) => page.island!['shelves']!;

  it.each([
    { html: 0, css: 0, found: { html: 0, css: 0 } },
    { html: 9, css: 10, found: { html: 0, css: 1 } },
    { html: 49, css: 25, found: { html: 4, css: 2 } },
    { html: 50, css: 50, found: { html: 5, css: 5 } },
  ])('have $found for $html and $css levels', ({ html, css, found }) => {
    expect(lookAt(createShelves({ html, css }))).toEqual(found);
  });

  it('are drawn again only when something was found', () => {
    const key = (html: number) => createShelves({ html, css: 3 }).cacheKey;
    expect(key(12)).toBe(key(19));
    expect(key(20)).not.toBe(key(19));
  });

  it.each(['computer', 'sideways', 'upright'] as const)(
    'can be seen next to the profile, and cover nothing: %s',
    async device => {
      useDevice(device);
      const page = await start();
      page.arrive();
      await page.open(...OPEN.profile);
      page.arrive();
      const shelves = shelvesOf(page);
      expect(shelves.isVisible).toBe(true);
      expect(lookAt(shelves)).toEqual({ html: 2, css: 0 });

      const { x, y, width, height } = page.scene.focus;
      // Phones on their side show more: a small one is 667 x 375
      const more =
        device === 'sideways' ? ((height * 667) / 375 - width) / 2 : 0;
      const area = {
        left: shelves.position.x,
        top: shelves.position.y,
        right: shelves.position.x + shelves.width,
        bottom: shelves.position.y + shelves.height,
      };
      expect(area.left).toBeGreaterThanOrEqual(x - more);
      expect(area.top).toBeGreaterThanOrEqual(y);
      expect(area.right).toBeLessThanOrEqual(x + width);

      const covers = (other: Node2D, top = other.position.y) => {
        const { x: left } = other.position;
        return (
          area.right > left &&
          area.left < left + other.width &&
          area.bottom > top &&
          area.top < top + other.height
        );
      };
      expect(covers(page.island!['sign']!)).toBe(false);
      const balloon = balloonOf(page);
      if (balloon) expect(covers(balloon)).toBe(false);
      expect(area.bottom).toBeLessThan(captainOf(page).position.y - 28);
    }
  );

  it('are empty again after starting over', async () => {
    const page = await start();
    await page.open(...OPEN.profile);
    expect(lookAt(shelvesOf(page))).toEqual({ html: 2, css: 0 });
    await page.open('Reset HTML', 'Cancel');
    page.find('Reset HTML').click();
    await vi.waitFor(() => expect(page.names()).toContain('Log out'));
    expect(lookAt(shelvesOf(page))).toEqual({ html: 0, css: 0 });
  });

  it('do not show the treasure of somebody who has logged out', async () => {
    const page = await start();
    expect(lookAt(shelvesOf(page))).toEqual({ html: 2, css: 0 });
    await page.open('Log out', 'Register');
    expect(lookAt(shelvesOf(page))).toEqual({ html: 0, css: 0 });
  });

  it('make room for a big sign on upright phones', async () => {
    useDevice('upright');
    vi.spyOn(
      LevelProgressionManager.prototype,
      'getCurrentLevelForMode'
    ).mockReturnValue(30);
    vi.spyOn(
      LevelProgressionManager.prototype,
      'resetProgressForMode'
    ).mockImplementation(async () => false);
    const page = await start();
    await page.open('Profile', 'Reset CSS');
    expect(shelvesOf(page).isVisible).toBe(true);
    await page.open('Reset CSS', 'Cancel');
    page.find('Reset CSS').click();
    // With the message, the sign needs one line more
    await vi.waitFor(() => expect(page.names()).toContain('Log out'));
    expect(shelvesOf(page).isVisible).toBe(false);
  });

  it('go away with the island on a slow computer', async () => {
    const page = await start();
    page.game.step(60, 100);
    expect(shelvesOf(page).parent).toBeUndefined();
  });
});

describe('The story of the grey map', () => {
  const setLevels = (html: number, css: number) => {
    const next = { html: html + 1, css: css + 1 };
    const progression = LevelProgressionManager.prototype;
    vi.spyOn(progression, 'getCurrentLevelForMode').mockImplementation(
      mode => next[mode]
    );
    return next;
  };
  const storyOf = (page: Page) =>
    (page.scene as unknown) instanceof StoryScene
      ? (page.scene as unknown as StoryScene)
      : undefined;
  /** Plays a level from the map, and wins it */
  async function winLevel(
    page: Page & { done: Record<GameMode, number> },
    mode: GameMode,
    level: number
  ) {
    const next = setLevels(
      mode === 'html' ? level - 1 : page.done.html,
      mode === 'css' ? level - 1 : page.done.css
    );
    await page.menus['openMap'](mode);
    page.find(`Level ${level}, next`).click();
    page.game.step(2);
    const scene = page.scene as unknown as GameLevelScene;
    vi.spyOn(scene['winChecker']!, 'isCorrect').mockReturnValue(true);
    page.game.step(2);
    next[mode] = level + 1;
    page.find('Show the map').click();
    await vi.waitFor(() => {
      page.game.step(2);
      expect(
        storyOf(page) ?? page.names().find(name => name === 'Back')
      ).toBeTruthy();
    });
  }
  const startWith = async (html: number, css: number) =>
    Object.assign(await start(), { done: { html, css } });
  /** What the map shows then */
  const skip = async (page: Page, tab: string) => {
    page.find('Skip').click();
    await vi.waitFor(() => {
      page.game.step(2);
      expect(page.find(tab)?.getAttribute('aria-pressed')).toBe('true');
    });
  };

  it('comes after the last HTML level, and leads to the CSS levels', async () => {
    const page = await startWith(49, 0);
    await winLevel(page, 'html', 50);
    expect(storyOf(page)!['story'].colors).toBe(0);
    expect(page.island).toBeUndefined();
    await skip(page, 'CSS 0/50');
    expect(page.island).toBeDefined();
  });

  it('knows how much CSS the player has done before it', async () => {
    const page = await startWith(49, 27);
    await winLevel(page, 'html', 50);
    expect(storyOf(page)!['story'].colors).toBe(2);
  });

  it('goes on after every tenth CSS level, with the whole map', async () => {
    const page = await startWith(50, 19);
    await winLevel(page, 'css', 20);
    const story = storyOf(page)!['story'];
    expect([story.colors, story.getsColor]).toEqual([1, true]);
    await skip(page, 'CSS 20/50');
  });

  it.each([
    ['html', 30],
    ['css', 20],
  ] as const)('is not there before it: %s %i', async (mode, level) => {
    const page = await startWith(29, 19);
    await winLevel(page, mode, level);
    expect(storyOf(page)).toBeUndefined();
    expect(page.names()).not.toContain('Story');
  });

  it('is not there in minimal mode', async () => {
    DeviceSettings.getInstance().playStyle = 'minimal';
    const page = await startWith(49, 0);
    await winLevel(page, 'html', 50);
    expect(storyOf(page)).toBeUndefined();
    expect(page.names()).not.toContain('Story');
  });

  it.each(['computer', 'sideways', 'upright'] as const)(
    'can be seen again from the map: %s',
    async device => {
      useDevice(device);
      setLevels(50, 14);
      const page = await start();
      await page.menus['openMap']('css');
      // The next level gets the focus a moment later, and that can be seen
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(page.find('Level 15, next'))
      );
      page.arrive();
      await expectGolden(page.game.canvas, `game/menu-map-story-${device}`);
      page.find('Story').click();
      page.game.step(2);
      expect((page.scene as unknown) instanceof StoryScene).toBe(true);
      const story = (page.scene as unknown as StoryScene)['story'];
      expect([story.colors, story.isNew]).toEqual([0, false]);
    }
  );

  it('can be seen again from both maps before there is any color', async () => {
    setLevels(50, 9);
    const page = await start();
    await page.menus['openMap']('css');
    page.find('Story').click();
    page.game.step(2);
    const story = (page.scene as unknown as StoryScene)['story'];
    expect([story.colors, story.isNew]).toEqual([0, true]);
    page.find('Skip').click();
    await vi.waitFor(() => {
      page.game.step(2);
      expect(page.find('CSS 9/50')?.getAttribute('aria-pressed')).toBe('true');
    });
  });

  it('is as grey as the first time when it is seen again', async () => {
    setLevels(50, 50);
    const page = await start();
    await page.menus['openMap']('html');
    page.find('Story').click();
    page.game.step(2);
    const story = (page.scene as unknown as StoryScene)['story'];
    expect([story.colors, story.isNew]).toEqual([0, true]);
  });
});

describe('The colors on the shelves', () => {
  it('come back with the CSS levels, for pieces that are found', () => {
    const isGrey = (html: number, css: number) =>
      Query.childrenByType(Sprite, createShelves({ html, css }))
        .filter(({ height }) => height === 15 || height === 17)
        .map(({ texture }) => {
          const data = readRGBA(texture.toCanvas());
          return Array.from(data).every(
            (value, i) => i % 4 === 3 || value === data[i - (i % 4)]
          );
        });
    expect(isGrey(50, 0)).toEqual([true, true, true, true, true]);
    expect(isGrey(50, 20)).toEqual([false, false, true, true, true]);
    expect(isGrey(50, 50)).toEqual([false, false, false, false, false]);
  });
});

describe('Clouds and ships', () => {
  const AREA = { x: 32, y: 224, width: 1664, height: 448 };
  const tickAt = (sky: Sky, seconds: number) =>
    sky.dispatchEvent(new TickEvent(1000 + seconds * 1000));
  const placesOf = (sky: Sky) =>
    [...sky['clouds'], ...sky['ships']].map(t => sky['getX'](t));
  /** With 100 pixels of nothing around it */
  const paint = (sky: Sky) => {
    const canvas = document.createElement('canvas');
    canvas.width = AREA.width + 200;
    canvas.height = AREA.height + 200;
    const context = canvas.getContext('2d')!;
    context.translate(100 - AREA.x, 100 - AREA.y);
    sky.draw(context);
    const data = readRGBA(canvas);
    return (x: number, y: number) => {
      const i = ((y - AREA.y + 100) * canvas.width + x - AREA.x + 100) * 4;
      return [...data.slice(i, i + 4)];
    };
  };

  it('are in front of a sky with the colours of the art pack', () => {
    const { tilemaps } = GlobalContext.get('assets')['Palm Tree Island'];
    for (let y = 0; y < 14 * 32; y += 1) {
      const row = Math.floor(y / 32);
      const tile = tilemaps['Sky and Water'].get(
        Math.min(4, Math.max(1, row - 9))
      );
      const [r, g, b] = readRGBA(tile.toCanvas()).slice((y % 32) * 32 * 4);
      const color = COLORS.filter(([start]) => start <= y).pop()![1];
      const hex = [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
      expect([y, color]).toEqual([y, `#${hex}`]);
    }
  });

  it('go along slowly, whatever the frame rate is', () => {
    const [smooth, slow] = [new Sky(AREA, true), new Sky(AREA, true)];
    tickAt(smooth, 0);
    tickAt(slow, 0);
    const before = placesOf(smooth);
    for (let i = 1; i <= 600; i += 1) tickAt(smooth, i / 60);
    tickAt(slow, 10);
    expect(placesOf(slow)).toEqual(placesOf(smooth));
    const moved = placesOf(smooth).map((x, i) => x - before[i]);
    expect(moved.every(way => way !== 0 && Math.abs(way) <= 50)).toBe(true);
    // One of the ships goes the other way
    expect(moved.filter(way => way < 0)).toHaveLength(1);
  });

  it('start again on the other side, when nobody can see them', () => {
    const sky = new Sky(AREA, true);
    tickAt(sky, 0);
    const travellers = [...sky['clouds'], ...sky['ships']];
    let previous = placesOf(sky);
    const jumps = new Set<number>();
    for (let second = 1; second < 1000; second += 1) {
      tickAt(sky, second);
      const now = placesOf(sky);
      now.forEach((x, i) => {
        if (Math.abs(x - previous[i]) <= 6) return;
        jumps.add(i);
        const { width } = travellers[i].picture;
        for (const place of [x, previous[i]]) {
          const visible =
            Math.min(place + width, AREA.x + AREA.width) -
            Math.max(place, AREA.x);
          expect(visible).toBeLessThanOrEqual(6);
        }
      });
      previous = now;
    }
    expect(jumps.size).toBe(travellers.length);
  });

  it('are never drawn next to the sky', () => {
    const sky = new Sky(AREA, true);
    tickAt(sky, 0);
    const { x: left, y: top, width, height } = AREA;
    for (const second of [0, 77, 160, 333, 420]) {
      tickAt(sky, second);
      const at = paint(sky);
      for (let i = -99; i < 100 + width; i += 1) {
        expect(at(left + i, top - 1)[3]).toBe(0);
        expect(at(left + i, top + height)[3]).toBe(0);
      }
      for (let y = top; y < top + height; y += 1) {
        const alphas = [-1, 0, width - 1, width].map(i => at(left + i, y)[3]);
        expect(alphas).toEqual([0, 255, 255, 0]);
      }
    }
  });

  it('swim on the horizon', () => {
    const sky = new Sky(AREA, false);
    const at = paint(sky);
    expect(sky['ships']).toHaveLength(3);
    for (const ship of sky['ships']) {
      const { width, height } = ship.picture;
      expect(ship.y + height).toBe(HORIZON + 1);
      const middle = sky['getX'](ship) + Math.floor(width / 2);
      // The hull covers the white line, and there is only sea below it
      expect(at(middle, HORIZON)).not.toEqual([255, 255, 255, 255]);
      expect(at(middle, HORIZON + 1)).toEqual([0x92, 0xa9, 0xce, 255]);
    }
  });

  it('stand still for those who do not like motion', async () => {
    wantNoMotion();
    const page = await start();
    const sky = Query.childrenByType(Sky, page.island!)[0];
    const before = placesOf(sky);
    page.game.step(1000);
    expect(placesOf(sky)).toEqual(before);
  });

  it('are behind one single big picture', () => {
    for (const kind of ['computer', 'sideways', 'upright'] as const) {
      const [sky, mash] = createScenery(kind).scenery.children;
      expect(sky).toBeInstanceOf(Sky);
      const big = mash.children
        .flatMap(layer => layer.children)
        .filter(child => (child as Node2D).cacheable);
      expect(big).toHaveLength(1);
    }
  });
});

describe('The chest on the beach', () => {
  const chestOf = (page: Page) => page.island!['chest']!;
  const press = (page: Page) => {
    const { x, y } = chestOf(page)['feet'];
    pressAt(page, x, y - 10);
  };

  it.each(['computer', 'sideways', 'upright'] as const)(
    'is next to the main menu, and nobody stands in front of it: %s',
    async device => {
      useDevice(device);
      const page = await start();
      page.arrive();
      const { x, width } = page.scene.focus;
      const feet = chestOf(page)['feet'];
      expect(feet.y).toBe(GROUND.beach);
      expect(feet.x - 15).toBeGreaterThan(x);
      expect(feet.x + 15).toBeLessThanOrEqual(x + width);
      const captain = captainOf(page).ownPosition.x;
      expect(feet.x - 15).toBeGreaterThan(captain + 12);
      expect(feet.x + 15).toBeLessThan(HATCH_X - 32);
      // Not behind the sign
      const sign = page.island!['sign']!;
      const isBelow = sign.position.y + sign.height < feet.y - 32;
      const isBeside = feet.x - 15 > sign.position.x + sign.width;
      expect(isBelow || isBeside).toBe(true);
    }
  );

  it('opens and closes, once each time', async () => {
    const page = await start();
    page.arrive();
    const { animations } =
      GlobalContext.get('assets')['Palm Tree Island Chest'];
    const shown = () => chestOf(page)['sprite'].currentFrame;
    expect(shown()).toBe(animations['Open'].frames[0]);
    page.game.step(100);
    expect(shown()).toBe(animations['Open'].frames[0]);

    press(page);
    expect(chestOf(page).isOpen).toBe(true);
    page.game.step(100);
    expect(shown()).toBe(animations['Open'].frames[4]);
    await expectPicture(page, 'chest');

    press(page);
    expect(chestOf(page).isOpen).toBe(false);
    page.game.step(100);
    expect(shown()).toBe(animations['Close'].frames[4]);
    expect(chestOf(page).children).toHaveLength(1);
  });

  it('only reacts to a press on it, and opens no menu', async () => {
    const page = await start();
    page.arrive();
    const { x, y } = chestOf(page)['feet'];
    pressAt(page, x - 25, y - 10);
    pressAt(page, x, y - 45);
    pressAt(page, x, y + 5);
    expect(chestOf(page).isOpen).toBe(false);
    press(page);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(chestOf(page).isOpen).toBe(true);
    expect(page.names()).toContain('Profile');
  });

  it('stays open while the player looks at another menu', async () => {
    const page = await start();
    page.arrive();
    press(page);
    await page.open(...OPEN.map);
    // Nobody can aim at something that moves
    press(page);
    page.arrive();
    await page.open('Back', 'Profile');
    page.arrive();
    expect(chestOf(page).isOpen).toBe(true);
  });

  it('is gone without the island', async () => {
    const page = await start();
    page.game.step(60, 100);
    press(page);
    expect(chestOf(page).isOpen).toBe(false);
  });
});

describe('Signs of other places', () => {
  const onHill: WaitingPlace = {
    ground: 'hill',
    x: 1128,
    isLookingLeft: false,
  };
  const click = (page: Page, place: 'hill' | 'beach' | 'jetty') => {
    const { x, y, width, height } = page.island!['getUsualSign'](place);
    pressAt(page, x + width / 2, y + height / 2);
  };

  it('can be clicked where the screen is wide enough', async () => {
    const page = await start();
    page.arrive();
    click(page, 'hill');
    await vi.waitFor(() => expect(page.names()).toContain('Level 23, next'));
    // Nobody can aim at something that moves
    click(page, 'beach');
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(page.names()).toContain('Level 23, next');
    page.arrive();
    click(page, 'beach');
    await vi.waitFor(() => expect(page.names()).toContain('Profile'));
  });

  it('a press next to them ends the way there', async () => {
    const page = await start();
    page.arrive();
    // While the view moves, wherever the press is
    await page.open(...OPEN.map);
    page.game.step(5);
    pressAt(page, 1100, 200);
    expect(page.island!['glide']).toBeUndefined();
    expect(captainOf(page).isWalking).toBe(false);
    // And when only the captain is still on his way
    await page.open('Back', 'Profile');
    page.game.step(WHOLE_WAY - 7);
    if (!captainOf(page).isWalking) captainOf(page).walkTo(onHill);
    expect(page.island!['glide']).toBeUndefined();
    pressAt(page, 930, 400);
    expect(captainOf(page).isWalking).toBe(false);
  });

  it('lead nowhere before logging in', async () => {
    const page = await start(false);
    page.arrive();
    click(page, 'beach');
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(page.names()).toContain('Login');
  });
});

describe('SpeedCheck', () => {
  const run = (check: SpeedCheck, ms: number, frame: number, from = 0) => {
    let now = from;
    for (; now < from + ms; now += frame) {
      check.onFrame(now);
    }
    return now;
  };

  it.each([
    { fps: 60, isSlow: false },
    // Some devices draw only so often to save their battery
    { fps: 30, isSlow: false },
    { fps: SLOWEST_FPS - 5, isSlow: true },
    { fps: 5, isSlow: true },
  ])('decides about $fps frames per second', ({ fps, isSlow }) => {
    const onSlow = vi.fn();
    run(new SpeedCheck(onSlow), 10_000, 1000 / fps);
    expect(onSlow).toHaveBeenCalledTimes(isSlow ? 1 : 0);
  });

  it('ignores a slow start and single slow frames', () => {
    const onSlow = vi.fn();
    const check = new SpeedCheck(onSlow);
    let now = run(check, 1000, 100);
    for (let i = 0; i < 40; i += 1) {
      now = run(check, 200, FRAME, now) + 150;
    }
    expect(onSlow).not.toHaveBeenCalled();
  });

  it('needs to be slow twice', () => {
    const onSlow = vi.fn();
    const check = new SpeedCheck(onSlow);
    const now = run(check, 3200, 100);
    run(check, 10_000, FRAME, now);
    expect(onSlow).not.toHaveBeenCalled();
  });

  it('does not count the time in another tab or in a level', () => {
    const onSlow = vi.fn();
    const check = new SpeedCheck(onSlow);
    let now = 0;
    for (let i = 0; i < 20; i += 1) {
      now = run(check, 900, 100, now) + 60_000;
    }
    for (let i = 0; i < 20; i += 1) {
      now = run(check, 900, 100, now) + 1000;
      check.pause();
    }
    expect(onSlow).not.toHaveBeenCalled();
  });
});

describe('On a slow computer', () => {
  const beSlow = (page: Page) => page.game.step(60, 100);

  it('the island disappears, and the menu stays as it is', async () => {
    const page = await start();
    const button = page.find('Continue - HTML level 23');
    await vi.waitFor(() => expect(document.activeElement).toBe(button));
    const before = button.getBoundingClientRect();

    beSlow(page);
    expect(page.island!['outdoors']!.scenery.parent).toBeUndefined();
    expect(page.find('Continue - HTML level 23')).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(button.getBoundingClientRect()).toEqual(before);
    await expectGolden(page.game.canvas, 'game/island-off');

    await page.open(...OPEN.settings);
    expect(page.island).toBeUndefined();
    // Also the next time
    forget();
    expect((await start()).island).toBeUndefined();
  });

  it('a form can still grow without it', async () => {
    const page = await start(false);
    beSlow(page);
    const sign = page.island!['sign']!;
    const { height } = sign;
    page.find('Login').click();
    await vi.waitFor(() => {
      page.game.step();
      expect(sign.height).toBeGreaterThan(height);
    });
    page.arrive();
    const visible = page.island!.children.filter(
      child => child instanceof Node2D && child !== sign
    );
    expect(visible).toEqual([]);
  });

  it('choosing the story again tries it again', async () => {
    const page = await start();
    beSlow(page);
    await page.open(...OPEN.settings);
    page.find('Story').click();
    page.game.step(2);
    expect(page.island).toBeDefined();
    beSlow(page);
    expect(DeviceSettings.getInstance().isSceneryTooSlow).toBe(true);
  });
});
