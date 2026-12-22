import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Vector, type Scene } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite, SpriteMash } from '@engine/elements';
import type { AssetsMap, Texture } from '@engine/loaders';
import { CharacterSelectionManager } from '@game';
import { LevelProgressionManager } from '@game/progression';
import { GameMenus, type MenuScene } from '@game/scenes';
import { AuthStateManager, SettingsService } from '@game/services';
import { DeviceSettings } from '@game/settings';
import { Ribbon } from '@gui';
import { Island, SLOWEST_FPS, SpeedCheck } from '@src/game/scenes/menu/island';
import { createScenery } from '@src/game/scenes/menu/island/scenery';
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
/** More than the way to another place takes, in frames */
const WHOLE_WAY = 50;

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

async function start(isLoggedIn = true) {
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
    game.step(2);
  });
  await menus.start();

  const buttons = () => [...game.root.querySelectorAll('button')];
  const names = () => buttons().map(nameOf);
  return {
    game,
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
    arrive: () => game.step(WHOLE_WAY),
  };
}
type Page = Awaited<ReturnType<typeof start>>;

const cameraOf = (page: Page) => page.island!['camera']!;
const captainOf = (page: Page) => page.island!['captain']!;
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
    await vi.waitFor(() => expect(page.names()).toContain('Map'));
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
    const scenery = createScenery('computer');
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

  it('lets the captain disappear here and appear there', async () => {
    const page = await start();
    page.arrive();
    await page.open(...OPEN.map);
    const leaving = page.island!['leavingCaptain']!;
    expect(captainOf(page).position.x).not.toBe(leaving.position.x);
    page.game.step(15);
    expect(leaving.opacity).toBeLessThan(1);
    expect(captainOf(page).opacity).toBe(0);
    page.arrive();
    expect(leaving.parent).toBeUndefined();
    expect(captainOf(page).opacity).toBe(1);
  });

  it('is a jump for those who do not like motion', async () => {
    wantNoMotion();
    const page = await start();
    const from = cameraOf(page);
    await page.open(...OPEN.map);
    expect(page.island!['glide']).toBeUndefined();
    expect(page.island!['leavingSign']).toBeUndefined();
    expect(cameraOf(page).x).not.toBe(from.x);
    expect(captainOf(page).opacity).toBe(1);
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
    expect(captainOf(page).opacity).toBe(1);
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
    const { opacity } = captainOf(page);
    expect(opacity).toBeGreaterThan(0);
    const sign = page.island!['sign']!;
    const { height } = sign;
    page.find('Login').click();
    await vi.waitFor(() => expect(sign.height).toBeGreaterThan(height));
    page.game.step(2);
    expect(captainOf(page).opacity).toBeGreaterThan(opacity);
    page.arrive();
    expect(page.island!.translation.y).not.toBe(0);
    expect(cameraOf(page)).toEqual(page.island!['target']);
  });
});

describe('Signs of other places', () => {
  const click = (page: Page, place: 'hill' | 'beach' | 'jetty') => {
    const { x, y, width, height } = page.island!['getUsualSign'](place);
    // The part of the scene that is at the left top of the canvas
    const { focus } = page.scene;
    const canvas = page.game.canvas.getBoundingClientRect();
    page.game.canvas.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 0,
        bubbles: true,
        clientX: canvas.left + x + width / 2 - Math.floor(focus.x),
        clientY: canvas.top + y + height / 2 - Math.floor(focus.y),
      })
    );
    page.game.step(2);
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
    expect(page.island!['scenery']!.parent).toBeUndefined();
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
