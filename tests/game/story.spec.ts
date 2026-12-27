import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalContext, Query, Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { CharacterSelectionManager } from '@game';
import { StoryScene } from '@game/scenes';
import { COLORS, getStory, type Story } from '@game/scenes/story';
import { Balloon } from '@gui';
import { Game } from '@tests/helpers/game';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { expectGolden } from '@tests/helpers/golden';
import { nameOf } from '@tests/helpers/gui';

const DEVICES = {
  computer: undefined,
  sideways: [844, 390],
  upright: [390, 664],
};
type Device = keyof typeof DEVICES;
const ALL_DEVICES = Object.keys(DEVICES) as Device[];
/** Longer than anything that happens without words */
const LONG = 6000;
/** Of all that can happen, for every progress of the player */
const STORIES = [0, 1, 2, 3, 4, 5].flatMap(tens => [
  { mode: 'html' as const, tens, story: getStory('html', tens) },
  ...(tens > 0
    ? [{ mode: 'css' as const, tens, story: getStory('css', tens) }]
    : []),
]);

function useDevice(device: Device) {
  const size = DEVICES[device];
  GlobalContext.set('deviceInfo', { isMobile: size !== undefined });
  if (size) {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(size[0]);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(size[1]);
  }
}

beforeEach(async () => {
  localStorage.clear();
  CharacterSelectionManager['instance'] = undefined as never;
  await loadGameAssets();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
  vi.restoreAllMocks();
  GlobalContext.set('deviceInfo', { isMobile: false });
  CharacterSelectionManager['instance'] = undefined as never;
});

function tell(story: Story) {
  const game = new Game();
  const onEnd = vi.fn();
  const scene = game.load(new StoryScene(story, onEnd));
  const { x, y, width, height } = scene.focus;
  game.renderer.setViewport(new Vector(width, height), new Vector(x, y));
  game.step(2);
  const find = (label: string) =>
    [...game.root.querySelectorAll('button')].find(b => nameOf(b) === label)!;
  return {
    game,
    scene,
    onEnd,
    /** Lets time go by */
    wait: (ms: number) => game.step(Math.ceil(ms / 50), 50),
    press: (label: string) => {
      find(label).click();
      game.step(2);
    },
    next: scene['next'],
    get colors() {
      return scene['map']['colors'].filter(c => c.isVisible).length;
    },
  };
}
type Page = ReturnType<typeof tell>;

async function expectPicture(page: Page, name: string) {
  // The button gets the focus a moment later, and that can be seen
  await vi.waitFor(() => expect(page.next.isFocused).toBe(true));
  page.game.step(1, 0);
  await expectGolden(page.game.canvas, `game/story-${name}`);
}

/** Reads everything, and returns it */
function read(page: Page): string[] {
  const lines: string[] = [];
  while (page.scene.words !== undefined && page.onEnd.mock.calls.length === 0) {
    lines.push(page.scene.words);
    page.press('Next');
  }
  return lines;
}

describe('The grey map', () => {
  it.each(ALL_DEVICES)('is drawn as designed: %s', async device => {
    useDevice(device);
    const page = tell(getStory('html', 0));
    page.wait(700);
    await expectPicture(page, `pieces-${device}`);
    page.wait(LONG);
    page.press('Next');
    await expectPicture(page, `grey-${device}`);
    page.press('Next');
    await expectPicture(page, `answer-${device}`);
  });

  it('says everything in its order, sails, and ends once', async () => {
    const story = getStory('html', 0);
    const page = tell(story);
    expect(page.scene.words).toBeUndefined();
    page.wait(LONG);
    expect(read(page)).toEqual(story.lines.map(({ text }) => text));
    page.wait(2600);
    await expectPicture(page, 'sailing');
    expect(page.onEnd).not.toHaveBeenCalled();
    page.wait(LONG);
    expect(page.onEnd).toHaveBeenCalledTimes(1);
    await expectPicture(page, 'sandbanks');
    page.press('Next');
    expect(page.onEnd).toHaveBeenCalledTimes(1);
  });

  it('has no color without CSS', () => {
    const page = tell(getStory('html', 0));
    page.wait(LONG);
    expect(page.colors).toBe(0);
    const { grey, pieces } = page.scene['map']['pictures'];
    for (const picture of [grey, ...pieces]) {
      const { width, height } = picture;
      const { data } = picture
        .toCanvas()
        .getContext('2d')!
        .getImageData(0, 0, width, height) as ImageData;
      for (let i = 0; i < data.length; i += 4) {
        expect(data[i]).toBe(data[i + 1]);
        expect(data[i]).toBe(data[i + 2]);
      }
    }
  });

  it('gives the answer to a press before the map is there', () => {
    const page = tell(getStory('html', 0));
    page.press('Next');
    expect(page.scene.words).toBe('The whole map! At last!');
    // The pieces are gone, and don't come again
    page.wait(300);
    expect(page.scene['map']['pieces'].some(p => p.isVisible)).toBe(false);
  });

  it('can be skipped at any time', () => {
    for (const presses of [0, 1, 3]) {
      const page = tell(getStory('html', 0));
      for (let i = 0; i < presses; i += 1) page.press('Next');
      page.press('Skip');
      expect(page.onEnd).toHaveBeenCalledTimes(1);
    }
    const page = tell(getStory('html', 0));
    page.game.tap('Escape');
    expect(page.onEnd).toHaveBeenCalledTimes(1);
  });

  it('starts with the focus on the button that goes on', async () => {
    const page = tell(getStory('html', 0));
    const focused = () => nameOf(document.activeElement as HTMLElement);
    await vi.waitFor(() => expect(focused()).toBe('Next'));
    page.game.tap('ArrowLeft');
    await vi.waitFor(() => expect(focused()).toBe('Skip'));
  });

  it('goes on after a press anywhere', () => {
    const page = tell(getStory('html', 0));
    const press = () => {
      const options = { button: 0, clientX: 30, clientY: 30, bubbles: true };
      page.game.canvas.dispatchEvent(new MouseEvent('mousedown', options));
      page.game.canvas.dispatchEvent(new MouseEvent('mouseup', options));
      page.game.step(2);
    };
    press();
    expect(page.scene.words).toBe('The whole map! At last!');
    press();
    expect(page.scene.words).toContain('grey');
  });

  it('waits for nothing if somebody does not like motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);
    const story = getStory('html', 0);
    const page = tell(story);
    expect(read(page)).toHaveLength(story.lines.length);
    expect(page.onEnd).toHaveBeenCalledTimes(1);
  });

  it('is arranged again when the phone is turned', () => {
    useDevice('sideways');
    const page = tell(getStory('html', 0));
    page.press('Next');
    useDevice('upright');
    page.scene.adaptToScreen();
    const { x, width, height } = page.scene.focus;
    expect(height).toBeGreaterThan(width);
    const [balloon] = Query.childrenByType(Balloon, page.scene);
    expect(balloon.position.x).toBeGreaterThanOrEqual(x);
    expect(balloon.position.x + balloon.width).toBeLessThanOrEqual(x + width);
  });

  it.each(['Crabby', 'PinkStar', 'FierceTooth'] as const)(
    'has another teacher than %s',
    character => {
      CharacterSelectionManager.getInstance().setSelectedCharacterType(
        character
      );
      const { scene } = tell(getStory('html', 0));
      const { teacher, captain } = scene['people'];
      expect(teacher.animation).not.toBe(scene['player'].animation);
      expect(captain.animation).not.toBe(scene['player'].animation);
    }
  );
});

describe('The color of the map', () => {
  it.each([1, 2, 3, 4, 5])('gets more after %s0 CSS levels', async tens => {
    const page = tell(getStory('css', tens));
    expect(page.colors).toBe(tens - 1);
    page.wait(LONG);
    expect(page.colors).toBe(tens);
    await expectPicture(page, `color-${tens}`);
    read(page);
    // Nobody goes anywhere
    expect(page.onEnd).toHaveBeenCalledTimes(1);
  });

  it('comes slowly, and the cross blinks', () => {
    const { scene, wait } = tell(getStory('css', 2));
    const part = scene['map']['colors'][1];
    wait(1000);
    expect(part.ownOpacity).toBeGreaterThan(0.1);
    expect(part.ownOpacity).toBeLessThan(0.9);

    const last = tell(getStory('css', 5));
    const cross = last.scene['map']['colors'][4];
    const seen = Array.from({ length: 40 }, () => {
      last.wait(50);
      return cross.isVisible;
    });
    const changes = seen.filter((is, i) => i > 0 && is !== seen[i - 1]);
    expect(changes.length).toBeGreaterThan(4);
    expect(seen[39]).toBe(true);
  });

  it('is there at once for those who did the CSS first', () => {
    const page = tell(getStory('html', COLORS));
    page.press('Next');
    expect(page.colors).toBe(COLORS);
    expect(read(page).join(' ')).not.toContain('grey');
    expect(page.onEnd).toHaveBeenCalledTimes(1);
  });
});

describe('Everything that is said', () => {
  it.each(ALL_DEVICES)('fits between the map and the heads: %s', device => {
    useDevice(device);
    for (const { story } of STORIES) {
      const page = tell(story);
      page.press('Next');
      const { map, focus } = {
        map: page.scene['map'],
        focus: page.scene.focus,
      };
      for (const { text } of story.lines) {
        expect(page.scene.words).toBe(text);
        const [balloon] = Query.childrenByType(Balloon, page.scene);
        const { x, y } = balloon.position;
        expect(y, text).toBeGreaterThanOrEqual(map.position.y + map.height);
        expect(x, text).toBeGreaterThanOrEqual(focus.x);
        expect(x + balloon.width, text).toBeLessThanOrEqual(
          focus.x + focus.width
        );
        page.press('Next');
      }
    }
  });

  it('is grey only as long as the map is', () => {
    for (const { mode, tens, story } of STORIES) {
      const words = story.lines.map(({ text }) => text).join(' ');
      if (mode === 'html' && tens < COLORS) expect(words).toContain('grey');
      if (tens === COLORS) expect(words).not.toContain('grey');
    }
  });

  it('is short enough to be read by everybody', () => {
    for (const { story } of STORIES) {
      expect(story.lines.length).toBeLessThanOrEqual(6);
    }
  });
});

it('leaves no picture behind that is empty', () => {
  const { scene, wait } = tell(getStory('html', 0));
  wait(LONG);
  const pieces = Query.childrenByType(Sprite, scene['map']);
  expect(pieces.every(({ texture }) => texture.width > 0)).toBe(true);
});
