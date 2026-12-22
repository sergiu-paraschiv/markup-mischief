import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import {
  Badge,
  crop,
  Group,
  Icon,
  OutlinedWindow,
  OutlineGroup,
  Panel,
  ProgressBar,
  Sign,
  StepTrail,
  Text,
  Window,
  type FrameStyle,
} from '@gui';
import { getTreasure } from '@src/gallery/treasure';
import { readRGBA } from '@tests/helpers/pixels';
import { look, mount, nameOf, setUpGui, useDevice } from '@tests/helpers/gui';

const here = () => new Vector();

beforeEach(async () => {
  await setUpGui();
  useDevice('computer');
});

/** The size of what is painted, and where it starts */
function painted(stage: ReturnType<typeof mount>) {
  const { canvas } = stage.render(2);
  const { width } = canvas;
  const data = readRGBA(canvas);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 0) {
      xs.push(((i - 3) / 4) % width);
      ys.push(Math.floor((i - 3) / 4 / width));
    }
  }
  const range = (values: number[]) => {
    const first = values.reduce((a, b) => Math.min(a, b));
    return [first, values.reduce((a, b) => Math.max(a, b)) - first + 1];
  };
  const [x, w] = range(xs);
  const [y, h] = range(ys);
  return { x, y, width: w, height: h };
}

describe('Panel', () => {
  const styles: FrameStyle[] = ['yellow', 'paper', 'map', 'white', 'scroll'];
  it.each(styles)('"%s" is exactly as big as it says', style => {
    for (const [width, height] of [
      [90, 80],
      [47, 33],
      [40, 60],
    ]) {
      const stage = mount(new Panel(here(), new Vector(width, height), style));
      expect(painted(stage)).toEqual({ x: 20, y: 20, width, height });
    }
  });

  it('does not become smaller than its art', () => {
    const { size } = new Panel(here(), new Vector(1, 1), 'paper');
    expect([size.width, size.height]).toEqual([14, 14]);
  });

  it('stays behind what is on it when it changes its size', () => {
    const panel = new Panel(here(), new Vector(60, 60), 'white');
    const icon = new Icon('close');
    icon.position = new Vector(20, 20);
    panel.addChild(icon);
    const stage = mount(panel);
    const middle = () =>
      readRGBA(stage.render(2).canvas, 40, 40, 6, 6).join(',');
    const before = middle();
    panel.setSize(new Vector(80, 70));
    expect([panel.width, panel.height]).toEqual([80, 70]);
    expect(middle()).toBe(before);
  });
});

describe('Sign', () => {
  it('fits its text, or has the size it is given', () => {
    const text = new Text('VOLUME', 1, 'caps');
    expect(new Sign(here(), 'VOLUME').width).toBe(text.width + 18);
    const { size } = new Sign(here(), 'VOLUME', { width: 70, height: 20 });
    expect([size.width, size.height]).toEqual([70, 20]);
  });

  it('is read aloud, also after it changes', () => {
    const sign = new Sign(here(), 'ONE');
    const stage = mount(sign);
    expect(stage.root.textContent).toBe('ONE');
    sign.setText('TWO');
    stage.render(2);
    expect(stage.root.textContent).toBe('TWO');
  });
});

describe('Window', () => {
  it('has buttons in its corners only when they do something', () => {
    const onClose = vi.fn();
    const onBack = vi.fn();
    const window = new Window(here(), new Vector(120, 90), { onClose, onBack });
    mount(window);
    window.closeButton!.getButtonElement().click();
    window.backButton!.getButtonElement().click();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onBack).toHaveBeenCalledOnce();

    const plain = new Window(here(), new Vector(120, 90));
    expect(plain.closeButton).toBeUndefined();
    expect(plain.backButton).toBeUndefined();
  });

  it.each(['green', 'yellow'] as const)(
    'has its buttons exactly on the corners of a %s frame',
    style => {
      const size = new Vector(120, 90);
      const { canvas } = mount(new Window(here(), size, { style }));
      const rgba = readRGBA(canvas);
      /** Between the first two dark lines on the way into the window */
      const middleOfBeam = (at: (step: number) => [number, number]) => {
        const dark: number[] = [];
        for (let step = 0; dark.length < 2; step += 1) {
          const [x, y] = at(step);
          const i = (y * canvas.width + x) * 4;
          if (rgba[i] === 0x33 && rgba[i + 3] === 255) dark.push(step);
        }
        return (dark[0] + dark[1] + 1) / 2;
      };
      // It is at 20, 20
      const corner = new Vector(
        middleOfBeam(step => [20 + step, 65]),
        middleOfBeam(step => [80, 20 + step])
      );

      const onClick = vi.fn();
      const { backButton, closeButton } = new Window(here(), size, {
        style,
        onBack: onClick,
        onClose: onClick,
      });
      const middle = (button: Node2D) =>
        button.ownPosition.add(button.size.div(2));
      expect(middle(backButton!)).toEqual(corner);
      expect(middle(closeButton!)).toEqual(
        new Vector(size.x - corner.x, corner.y)
      );
    }
  );

  it('gives the content less space when there is more around it', () => {
    const height = (options: ConstructorParameters<typeof Window>[2]) =>
      new Window(here(), new Vector(120, 90), options).content.height;
    const free = height({});
    expect(free).toBe(90 - 11 - 12);
    expect(height({ paper: 'paper' })).toBeLessThan(free);
    // The title would touch the content of a yellow window
    const yellow = height({ style: 'yellow' });
    expect(height({ style: 'yellow', title: 'HELLO' })).toBeLessThan(yellow);
  });

  it('hides the words behind it, and says its title', () => {
    const behind = new Text('behind');
    behind.isReadAloud = true;
    behind.position = new Vector(40, 40);
    const window = new Window(new Vector(10, 10), new Vector(120, 90), {
      title: 'HELLO',
    });
    const all = new Group(here(), new Vector(150, 120), [behind, window]);
    const stage = mount(all);
    const [hidden, title] = ['behind', 'HELLO'].map(
      words =>
        [...stage.root.querySelectorAll('div')].find(
          element => nameOf(element) === words
        )!
    );
    expect(hidden.style.clipPath).not.toBe('');
    expect(title.style.clipPath).toBe('');
  });
});

describe('Window around its content', () => {
  it('leaves exactly the space that is asked for', () => {
    for (const style of ['green', 'yellow'] as const) {
      for (const title of [undefined, 'HELLO']) {
        const size = new Vector(90, 50);
        const window = Window.around(here(), size, {
          style,
          title,
          paper: 'paper',
        });
        expect(window.content.size).toEqual(size);
        window.setContentSize(new Vector(100, 80));
        expect(window.content.size).toEqual(new Vector(100, 80));
      }
    }
  });
});

describe('OutlinedWindow', () => {
  const content = new Vector(80, 40);

  it('has a size with everything that sticks out, also after a change', () => {
    const createLogo = () =>
      new Group(here(), new Vector(150, 30), [
        new Panel(here(), new Vector(150, 30), 'paper'),
      ]);
    const ribbon = [{ text: 'EXIT', onClick: vi.fn() }];
    for (const options of [
      {},
      { title: 'HELLO', onBack: vi.fn() },
      { logo: createLogo() },
      { logo: createLogo(), ribbon },
      { second: { content: new Sign(here(), 'MORE'), place: 'right' }, ribbon },
      {
        second: { content: new Sign(here(), 'MORE'), place: 'below' },
        logo: createLogo(),
      },
    ] as const) {
      const window = new OutlinedWindow(here(), content, options);
      const stage = mount(window, 320, 260);
      for (const size of [content, new Vector(120, 70)]) {
        window.setContentSize(size);
        const { x, y, width, height } = painted(stage);
        expect(x).toBeGreaterThanOrEqual(20);
        expect(y).toBeGreaterThanOrEqual(20);
        expect(x + width).toBeLessThanOrEqual(20 + window.width);
        expect(y + height).toBeLessThanOrEqual(20 + window.height);
      }
    }
  });

  it('makes a second board fit to the first', () => {
    const create = (place: 'right' | 'below', first: Vector) => {
      const second = new Group(here(), new Vector(50, 60));
      const window = new OutlinedWindow(here(), first, {
        second: { content: second, place },
      });
      mount(window);
      const boards = [window['window'], window['second']!];
      return { window, second, boards };
    };
    // Whichever is bigger decides
    for (const first of [content, new Vector(80, 100)]) {
      const { boards, second, window } = create('right', first);
      const [a, b] = boards;
      expect(b.height).toBe(a.height);
      expect(b.position.y).toBe(a.position.y);
      expect(b.position.x).toBeGreaterThanOrEqual(a.position.x + a.width);
      // In the middle
      for (const [board, node, height] of [
        [a, window.content, first.height],
        [b, second, 60],
      ] as const) {
        const above = node.position.y - board.content.position.y;
        const below = board.content.height - height - above;
        expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
      }
    }
    const [a, b] = create('below', content).boards;
    expect(b.width).toBe(a.width);
    expect(b.position.x).toBe(a.position.x);
    expect(b.position.y).toBeGreaterThanOrEqual(a.position.y + a.height);
  });

  it('has a back button only when it does something', () => {
    const onBack = vi.fn();
    const window = new OutlinedWindow(here(), content, { onBack });
    mount(window);
    window.backButton!.getButtonElement().click();
    expect(onBack).toHaveBeenCalledOnce();
    expect(new OutlinedWindow(here(), content).backButton).toBeUndefined();
  });
});

describe('OutlineGroup', () => {
  it('goes around everything in it, also after a change', () => {
    const panel = new Panel(new Vector(5, 5), new Vector(40, 30), 'paper');
    const group = new OutlineGroup(here(), new Vector(100, 80), [panel]);
    const stage = mount(group);
    expect(painted(stage)).toEqual({ x: 24, y: 24, width: 42, height: 32 });

    panel.setSize(new Vector(60, 50));
    group.update();
    expect(painted(stage)).toEqual({ x: 24, y: 24, width: 62, height: 52 });
    expect([group.width, group.height]).toEqual([100, 80]);
  });

  it('leaves out what is hidden', () => {
    const [shown, hidden] = [0, 60].map(
      x => new Panel(new Vector(x, 0), new Vector(30, 30), 'paper')
    );
    hidden.isVisible = false;
    const size = new Vector(100, 40);
    const stage = mount(new OutlineGroup(here(), size, [shown, hidden]));
    expect(painted(stage).width).toBe(32);
  });
});

describe('ProgressBar', () => {
  it('tells screen readers how much there is', () => {
    const bar = new ProgressBar(here(), { label: 'Health', value: 3, max: 5 });
    const element = bar.attachedDOM!;
    expect(element.getAttribute('role')).toBe('progressbar');
    expect(nameOf(element)).toBe('Health');
    expect(element.getAttribute('aria-valuemax')).toBe('5');
    expect(element.getAttribute('aria-valuenow')).toBe('3');
    bar.value = 4;
    expect(element.getAttribute('aria-valuenow')).toBe('4');
  });

  it('never has more than all or less than nothing', () => {
    const bar = new ProgressBar(here(), { label: 'Health' });
    bar.value = 500;
    expect(bar.value).toBe(100);
    bar.value = -5;
    expect(bar.value).toBe(0);
  });

  it('only looks full or empty when it is', () => {
    const bar = new ProgressBar(here(), { label: 'Health', length: 40 });
    const stage = mount(bar);
    const looks = [0, 0.1, 50, 99.9, 100].map(value => {
      bar.value = value;
      return look(stage);
    });
    expect(new Set(looks).size).toBe(5);
  });
});

describe('StepTrail', () => {
  const create = (options = {}) =>
    new StepTrail(here(), {
      label: 'Levels to the potion',
      width: 120,
      prize: getTreasure()[0].picture,
      ...options,
    });

  it('tells screen readers how far it is', () => {
    const trail = create({ done: 3 });
    const element = trail.attachedDOM!;
    expect(element.getAttribute('role')).toBe('progressbar');
    expect(nameOf(element)).toBe('Levels to the potion');
    expect(element.getAttribute('aria-valuemax')).toBe('10');
    expect(element.getAttribute('aria-valuenow')).toBe('3');
    trail.done = 4;
    expect(trail.done).toBe(4);
    expect(element.getAttribute('aria-valuenow')).toBe('4');
  });

  it('looks different after each step, and for the one that is next', () => {
    const trail = create();
    const stage = mount(trail);
    const looks = Array.from({ length: 11 }, (_, done) => {
      trail.done = done;
      return look(stage);
    });
    trail.done = 3;
    trail.here = 4;
    const withHere = look(stage);
    trail.here = undefined;
    expect(look(stage)).toBe(looks[3]);
    expect(look(mount(create({ done: 3, here: 4 })))).toBe(withHere);
    looks.push(withHere, look(mount(create({ done: 3, on: 'rock' }))));
    expect(new Set(looks).size).toBe(13);
  });

  it('shows the colors of the prize only at the end', () => {
    const trail = create({ width: 60, steps: 3, done: 2 });
    const stage = mount(trail);
    const colors = () => {
      const data = readRGBA(stage.render(2).canvas, 60, 14, 20, 26);
      const found = new Set<string>();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 0) found.add(data.slice(i, i + 4).join());
      }
      return found.size;
    };
    expect(colors()).toBe(1);
    trail.done = 3;
    expect(colors()).toBeGreaterThan(3);
  });

  it('never goes below its own height, also with a high prize', () => {
    const prize = getTreasure()[2].picture;
    expect(prize.height).toBeGreaterThan(14);
    const { y, height } = painted(mount(create({ prize, done: 10 })));
    expect(y + height).toBeLessThanOrEqual(20 + 14);
  });
});

describe('Badge', () => {
  it.each(['pixel', 'crisp'] as const)(
    'has a plate around its text with the %s font',
    async font => {
      await setUpGui(font);
      const badge = new Badge(here(), '3');
      expect([badge.width, badge.height]).toEqual([7, 8]);
      badge.setText('42');
      expect(badge.width).toBe(13);
      // The letters may be narrower than their space
      expect(painted(mount(badge)).width).toBeGreaterThan(10);
    }
  );
});

describe('Icon', () => {
  it('is only read aloud when it is described', () => {
    const icon = new Icon('trophy');
    expect(icon.attachedDOM).toBeUndefined();
    expect(nameOf(icon.describe().attachedDOM)).toBe('Trophy');
    expect(nameOf(icon.describe('You won').attachedDOM)).toBe('You won');
  });

  it('is not mixed up with others that were drawn before', () => {
    // Pictures of texts are kept by their name, and icons have no letters
    const [close, check] = (['close', 'check'] as const).map(name =>
      look(mount(new Icon(name)))
    );
    expect(close).not.toBe(check);
  });
});

describe('Text', () => {
  it('is not mixed up with the same words that have a padding', () => {
    const padded = new Text('Apple');
    padded.padding = new Vector(7, 5);
    const plain = painted(mount(new Text('Apple')));
    const moved = painted(mount(padded));
    expect(moved.x).toBe(plain.x + 7);
    expect(moved.y).toBe(plain.y + 5);
  });
});

describe('Group', () => {
  it('has the size it is given', () => {
    const group = new Group(here(), new Vector(10, 20));
    expect([group.width, group.height]).toEqual([10, 20]);
    group.setSize(new Vector(30, 40));
    expect([group.width, group.height]).toEqual([30, 40]);
  });
});

describe('crop', () => {
  it('gives the same picture when nothing is cut', () => {
    const [{ picture: texture }] = getTreasure();
    expect(crop(texture, 0, 0, texture.width, texture.height)).toBe(texture);
    expect(crop(texture, 1, 1, 2, 2).width).toBe(2);
    expect(crop(texture, 1, 1, 2, 2)).toBe(crop(texture, 1, 1, 2, 2));
  });
});
