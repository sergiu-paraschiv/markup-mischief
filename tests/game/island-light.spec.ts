import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Vector, type Scene } from '@engine/core';

import { GameLight } from '@game/light';
import { GameMenus, MenuScene } from '@game/scenes';
import { DeviceSettings } from '@game/settings';
import { Island, type Place } from '@src/game/scenes/menu/island';
import { GROUND } from '@src/game/scenes/menu/island/scenery';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';
import {
  ALPHA,
  average,
  getLitPicture,
  middleOf,
  overlaysOf,
  readLight,
  readMask,
  RED,
} from '@tests/helpers/light';

const noop = () => undefined;
const settings = () => DeviceSettings.getInstance();

beforeEach(async () => {
  localStorage.clear();
  DeviceSettings['instance'] = undefined;
  GlobalContext.set('deviceInfo', { isMobile: false });
  await loadGameAssets();
});

function useUprightPhone() {
  GlobalContext.set('deviceInfo', { isMobile: true });
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(844);
}

const MENU = {
  jetty: 'Login',
  beach: 'Start',
  hill: 'Map',
  settings: 'Settings',
  profile: 'Profile',
};
/** More than the view needs to another place, in frames */
const WHOLE_WAY = 60;

/** The menus on the island like in the app, but without the server */
function start(place: Place = 'beach', { isForced = true } = {}) {
  const game = new Game();
  const light = new GameLight(game.renderer, { isForced });
  const island = new Island(noop);
  const show = (scene: Scene & { focus: MenuScene['focus'] }) => {
    game.load(scene);
    const { x, y, width, height } = scene.focus;
    game.renderer.setViewport(
      new Vector(width, height),
      new Vector(Math.floor(x), Math.floor(y))
    );
    light.enter(scene);
    game.step();
  };
  const open = (next: Place) => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      type: 'button' as const,
      label: `${MENU[next]} ${i + 1}`,
    }));
    const scene = new MenuScene(items, { title: MENU[next] });
    scene.standOn(island, next);
    show(scene);
    return scene;
  };
  const scene = open(place);
  game.step(30);
  return { game, light, island, scene, open, show };
}
type Started = ReturnType<typeof start>;

const sunOf = ({ island }: Started) => island['outdoors']!.sun;
/** From the island to where it is in the scene */
const inScene = ({ island }: Started, x: number, y: number) =>
  new Vector(x, y).add(island.translation);
const kindsOf = ({ light }: Started) =>
  [...light['overlays'].entries()]
    .filter(([, overlay]) => overlaysOf({ light }).includes(overlay as never))
    .map(([kind]) => kind);

describe('The light on the island', () => {
  it.each(['beach', 'hill', 'jetty', 'settings', 'profile'] as const)(
    'is drawn as designed: %s',
    async place => {
      await expectGolden(
        getLitPicture(start(place)),
        `game/island-light-${place}`
      );
    }
  );

  it.each(['settings', 'profile'] as const)(
    'has lanterns beside the sign on upright phones: %s',
    async place => {
      useUprightPhone();
      await expectGolden(
        getLitPicture(start(place)),
        `game/island-light-${place}-upright`
      );
    }
  );

  it('comes from the sun outside, and from lamps in the ship', () => {
    expect(kindsOf(start('beach'))).toEqual(['sun']);
    expect(kindsOf(start('settings'))).toEqual(['lamps']);
  });

  it('is both on the way from one to the other', () => {
    const started = start('beach');
    started.open('settings');
    const seen: string[] = [];
    for (let i = 0; i < WHOLE_WAY; i += 1) {
      started.game.step();
      seen.push(kindsOf(started).join('+'));
    }
    expect(seen[0]).toBe('sun');
    expect(seen).toContain('sun+lamps');
    expect(seen[seen.length - 1]).toBe('lamps');
  });

  it('goes on from menu to menu', () => {
    const started = start('beach');
    const { light, game } = started;
    const [overlay] = overlaysOf(started);
    const begin = light['start'];
    started.open('hill');
    expect(light['start']).toBe(begin);
    expect(light['strength']).toBe(1);
    game.step(WHOLE_WAY);
    expect(overlaysOf(started)).toEqual([overlay]);
  });

  it('takes the sun along to the next sign, without a jump', () => {
    const started = start('beach');
    const before = sunOf(started).x;
    started.open('hill');
    let last = sunOf(started).x;
    expect(last).toBe(before);
    for (let i = 0; i < WHOLE_WAY; i += 1) {
      started.game.step();
      const { x } = sunOf(started);
      expect(x - last).toBeGreaterThanOrEqual(0);
      expect(x - last).toBeLessThan(12);
      last = x;
    }
    expect(last).toBeGreaterThan(before + 100);
    // The light goes with it
    const at = inScene(started, last, 330);
    const read = readLight(started);
    expect(average(read, at.x + 4, at.y - 34, RED)).toBeGreaterThan(60);
  });

  it('knows what is where, also after the view has moved', () => {
    const started = start('beach');
    started.open('hill');
    started.game.step(WHOLE_WAY);
    const { island } = started;
    const read = readMask(started);
    expect(read(middleOf(island['sign']!))).toBe('0,0,255');
    // The ground, a bit below the grass
    expect(read(inScene(started, 1140, GROUND.hill + 6))).toBe('255,0,0');
    const captain = island['captain']!.ownPosition;
    expect(read(inScene(started, captain.x, captain.y - 8))).toBe('255,0,0');
    expect(read(inScene(started, sunOf(started).x + 6, 326))).toBe('0,0,0');
  });

  it('leaves the open sign as it is', () => {
    for (const place of ['beach', 'settings'] as const) {
      const started = start(place);
      const { x, y } = middleOf(started.island['sign']!);
      const read = readLight(started);
      expect(average(read, x, y, ALPHA)).toBe(0);
      expect(average(read, x, y, RED)).toBe(0);
    }
  });

  it('is no sunlight in the ship', () => {
    useUprightPhone();
    const started = start('beach');
    const { light, game } = started;
    // A bit of the way down: the sea on the left is as deep as the ship
    started.open('settings');
    for (let i = 0; i < WHOLE_WAY && kindsOf(started).length < 2; i += 1) {
      game.step();
    }
    expect(kindsOf(started)).toEqual(['sun', 'lamps']);
    const [sun] = overlaysOf({ light });
    const read = readLight(started);
    expect(sun.canvas.isConnected).toBe(true);
    const inShip = inScene(started, 830, 616);
    expect(average(read, inShip.x, inShip.y, ALPHA)).toBe(0);
    expect(average(read, inShip.x, inShip.y, RED)).toBe(0);
  });

  it('is only there with the scenery', () => {
    const started = start('beach');
    started.show(new MenuScene([{ type: 'button', label: 'Plain' }]));
    expect(overlaysOf(started)).toHaveLength(0);

    const again = start('beach');
    again.island.hideScenery();
    again.game.step(2);
    expect(overlaysOf(again)).toHaveLength(0);
  });

  it('stands still for those who want no motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);
    const started = start('beach');
    const look = () => {
      const read = readLight(started);
      // The captain breathes on the right of that
      const at = inScene(started, sunOf(started).x - 40, 440);
      return Array.from({ length: 40 }, (_, i) =>
        read({ x: at.x + i, y: at.y }).join()
      );
    };
    const before = look();
    started.game.step(90);
    expect(look()).toEqual(before);

    started.open('settings');
    const [, lamps] = started.island['outdoors']!.lights;
    if (lamps.kind !== 'lamps') throw new Error('No lamps');
    const { x } = lamps.lamps[0];
    started.game.step(90);
    expect(lamps.lamps[0].x).toBe(x);
  });

  it('is not there without a graphics card', () => {
    const started = start('beach', { isForced: false });
    expect(overlaysOf(started)).toHaveLength(0);
    expect(started.light.isPossible).toBe(false);
  });

  it('goes off by itself where it is slow, but the island stays', () => {
    const started = start('beach');
    const { game, island } = started;
    // The processor draws the light here, so that many frames take long
    game.renderer.setViewport(new Vector(64, 64), new Vector(700, 350));
    game.step(320, 1000 / 40);
    expect(overlaysOf(started)).toHaveLength(0);
    expect(settings().hasLight).toBe(false);
    expect(island['outdoors']!.scenery.parent).toBeDefined();
  });
});

describe('Where the menus are slow', () => {
  const openMenus = (canHaveLight: boolean) => {
    const game = new Game();
    const menus = new GameMenus(
      scene => game.load(scene),
      () => canHaveLight
    );
    menus['openSettings'](noop);
    return { game, menus };
  };
  const beSlow = (game: Game) => game.step(60, 100);

  it('only the light goes first, and then the island is measured', () => {
    const { game, menus } = openMenus(true);
    beSlow(game);
    expect(menus['island']).toBeDefined();
    expect(settings().isSceneryTooSlow).toBe(false);
    settings().noteSlowLight();
    // It was the light
    game.step(300, 1000 / 60);
    expect(menus['island']).toBeDefined();
  });

  it('the island goes too if that did not help', () => {
    const { game, menus } = openMenus(true);
    beSlow(game);
    settings().noteSlowLight();
    beSlow(game);
    expect(menus['island']).toBeUndefined();
    expect(settings().isSceneryTooSlow).toBe(true);
  });

  it('the island goes at once where there is no light', () => {
    const { game, menus } = openMenus(false);
    beSlow(game);
    expect(menus['island']).toBeUndefined();
  });
});

describe('The setting in the main menu', () => {
  const openSettings = (canHaveLight?: () => boolean) => {
    const game = new Game();
    const menus = new GameMenus(scene => game.load(scene), canHaveLight);
    menus['openSettings'](noop);
    game.step(2);
    const find = (name: string) =>
      [...game.root.querySelectorAll('button')].find(
        button => nameOf(button) === name
      );
    return { game, find };
  };

  it('switches the light', () => {
    const { find, game } = openSettings(() => true);
    expect(settings().hasLight).toBe(true);
    find('Off')!.click();
    game.step();
    expect(settings().hasLight).toBe(false);
    find('On')!.click();
    expect(settings().hasLight).toBe(true);
  });

  it('is only there where it does something', () => {
    expect(openSettings().find('Off')).toBeUndefined();
    settings().playStyle = 'minimal';
    expect(openSettings(() => true).find('Off')).toBeUndefined();
  });
});
