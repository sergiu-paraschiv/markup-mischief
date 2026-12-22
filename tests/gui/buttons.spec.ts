import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Vector } from '@engine/core';
import {
  ArrowButton,
  Button,
  getUiScale,
  createIconWordButton,
  createMainButton,
  createTileButton,
  Icon,
  IconButton,
  Magnifier,
  PictureButton,
  Ribbon,
  RibbonTabs,
  SlotGrid,
  Text,
  type SpriteButton,
} from '@gui';
import { getTreasure } from '@src/gallery/treasure';
import { look, mount, nameOf, setUpGui, useDevice } from '@tests/helpers/gui';
import { readRGBA } from '@tests/helpers/pixels';

const here = () => new Vector();

beforeEach(async () => {
  await setUpGui();
  useDevice('computer');
});

const BUTTONS: { name: string; create: () => SpriteButton }[] = [
  { name: 'IconButton', create: () => new IconButton(here(), 'settings') },
  { name: 'ArrowButton', create: () => new ArrowButton(here(), 'left') },
  {
    name: 'Button with a size',
    create: () =>
      new Button(here(), new Text('OK', 1, 'caps'), 'secondary', {
        size: new Vector(30, 14),
      }),
  },
  {
    name: 'PictureButton',
    create: () =>
      new PictureButton(here(), new Icon('skull'), new Vector(40, 30), {
        label: 'Skull',
      }),
  },
  {
    name: 'button with an icon and a word',
    create: () =>
      createIconWordButton(here(), 'settings', { label: 'Settings' }),
  },
  {
    name: 'section of a Ribbon',
    create: () =>
      new Ribbon(here(), [{ text: 'INFO', onClick: vi.fn() }]).getButton(0)!,
  },
];

describe('A locked button', () => {
  const create = (isLocked: boolean) =>
    new Button(here(), new Text('12'), 'primary', {
      size: new Vector(24, 21),
      isLocked,
    });

  it('is faded and cannot be pressed', () => {
    const locked = create(true);
    locked.action = vi.fn();
    const stage = mount(locked);
    expect(locked.isDisabled).toBe(true);
    expect(locked.getButtonElement().disabled).toBe(true);
    locked.getButtonElement().click();
    locked.activate();
    expect(locked.action).not.toHaveBeenCalled();
    expect(look(stage)).not.toBe(look(mount(create(false))));
  });
});

describe.each(BUTTONS)('$name', ({ create }) => {
  const mountButton = () => {
    const button = create();
    const action = vi.fn();
    button.action = action;
    const top = (button.parent as SpriteButton | undefined) ?? button;
    const shown = new Magnifier(top, getUiScale());
    return { button, action, stage: mount(shown) };
  };

  it('is pressed by the mouse and the keyboard', async () => {
    const { button, action } = mountButton();
    await userEvent.click(button.getButtonElement());
    expect(action).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Enter}');
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('looks different in each state', () => {
    const { button, stage } = mountButton();
    const element = button.getButtonElement();
    const looks = [look(stage)];
    const send = (event: Event) => {
      element.dispatchEvent(event);
      looks.push(look(stage));
    };
    send(new MouseEvent('mouseenter'));
    send(new Event('pointerdown'));
    send(new Event('pointerup'));
    expect(looks[3]).toBe(looks[1]);
    send(new MouseEvent('mouseleave'));
    expect(looks[4]).toBe(looks[0]);
    send(new FocusEvent('focus'));
    element.dispatchEvent(new FocusEvent('blur'));
    button.setDisabled(true);
    looks.push(look(stage));
    // normal, hover, pressed, focus and disabled
    expect(new Set(looks).size).toBe(5);
  });

  it('has a name, and does nothing while it is disabled', () => {
    const { button, action } = mountButton();
    expect(nameOf(button.getButtonElement())).not.toBe('');
    button.setDisabled(true);
    button.getButtonElement().click();
    button.activate();
    expect(action).not.toHaveBeenCalled();
  });

  it('is easy to hit with a finger', () => {
    useDevice('phone');
    const { button } = mountButton();
    const { width, height } = button.getButtonElement().getBoundingClientRect();
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  });
});

describe('names of buttons', () => {
  const name = (button: SpriteButton) => nameOf(button.getButtonElement());

  it('come from the icon, the text or the label', () => {
    expect(name(new IconButton(here(), 'close'))).toBe('Close');
    expect(name(new IconButton(here(), 'left', { label: 'Back' }))).toBe(
      'Back'
    );
    expect(name(new Button(here(), new Text('Start')))).toBe('Start');
    expect(name(new Button(here(), new Icon('play')))).toBe('Play');
    expect(name(new ArrowButton(here(), 'left'))).toBe('Previous');
    expect(name(new ArrowButton(here(), 'right'))).toBe('Next');
    expect(name(new ArrowButton(here(), 'right', { label: 'Page 2' }))).toBe(
      'Page 2'
    );
  });
});

describe('PictureButton', () => {
  it('is as high with an icon as without one', () => {
    const [plain, icon] = [
      new Button(here(), new Text('Settings'), 'secondary'),
      createIconWordButton(here(), 'settings', { label: 'Settings' }),
    ];
    expect(icon.height).toBe(plain.height);
    expect(icon.width).toBeGreaterThan(plain.width);
  });

  it.each(['computer', 'phone'] as const)(
    'has its icon on the same line as its word, on a %s',
    device => {
      useDevice(device);
      const button = createIconWordButton(here(), 'levels', { label: 'H' });
      const { canvas } = mount(button);
      const data = readRGBA(canvas);
      /** The last row with the colour of texts, between the borders */
      const lastRow = (from: number, to: number) => {
        let last = 0;
        for (let y = 20 + 4; y < 20 + button.height - 4; y += 1) {
          for (let x = 20 + from; x < 20 + to; x += 1) {
            const i = (y * canvas.width + x) * 4;
            if (data.slice(i, i + 3).join() === '51,50,61') {
              last = y - 20;
            }
          }
        }
        return last;
      };
      const icon = lastRow(7, 13);
      expect(icon).toBeGreaterThan(0);
      expect(icon).toBe(lastRow(17, button.width - 5));
    }
  );

  it('says its name once, and has its action from the start', () => {
    const onClick = vi.fn();
    const button = createIconWordButton(here(), 'trophy', {
      label: 'Profile',
      onClick,
    });
    const stage = mount(button);
    button.getButtonElement().click();
    expect(onClick).toHaveBeenCalledOnce();
    const names = [...stage.root.querySelectorAll('div,button')]
      .map(element => nameOf(element))
      .filter(name => name === 'Profile');
    expect(names).toHaveLength(1);
  });
});

describe('Ribbon', () => {
  it('says its title aloud, but a button says it only once', () => {
    const stage = mount(
      new Ribbon(here(), [{ text: 'TITLE' }, { text: 'GO', onClick: vi.fn() }])
    );
    const texts = [...stage.root.querySelectorAll('div')].map(nameOf);
    expect(texts).toEqual(['TITLE']);
    expect(nameOf(stage.root.querySelector('button')!)).toBe('GO');
  });

  it('only has buttons where something happens', () => {
    const onClick = vi.fn();
    const ribbon = new Ribbon(here(), [
      { text: 'TITLE' },
      { text: 'GO', onClick },
      { text: 'LOCKED', onClick, isDisabled: true },
    ]);
    mount(ribbon, 300);
    expect(ribbon.getButton(0)).toBeUndefined();
    ribbon.getButton(1)!.getButtonElement().click();
    ribbon.getButton(2)!.getButtonElement().click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is as wide as its sections, or wider if they do not fit', () => {
    const plain = { start: 'cut', end: 'cut' } as const;
    const width = (section: number) =>
      new Ribbon(here(), [{ text: 'A', width: section }], plain).width;
    expect(width(100)).toBe(100);
    expect(width(5)).toBe(40);
  });
});

describe('SlotGrid', () => {
  const create = (onSelect = vi.fn()) => {
    const items = getTreasure();
    const grid = new SlotGrid(here(), { columns: 3, rows: 2, items, onSelect });
    const stage = mount(grid);
    const buttons = [...stage.root.querySelectorAll('button')];
    return { grid, stage, buttons, onSelect, items };
  };

  it('says what is in each slot', () => {
    const { buttons } = create();
    expect(buttons.map(nameOf)).toEqual([
      'Mana potion, 3',
      'Life potion, 2',
      'Rum',
      'Map',
      'Empty',
      'Empty',
    ]);
  });

  it('selects what is clicked', async () => {
    const { grid, stage, buttons, onSelect, items } = create();
    const before = look(stage);
    await userEvent.click(buttons[2]);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(2, items[2]);
    expect(grid.selected).toBe(2);
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
      'true',
      'false',
      'false',
      'false',
    ]);
    expect(look(stage)).not.toBe(before);
  });

  it('is one stop for the Tab key, and the arrow keys go on from there', async () => {
    const { grid, buttons } = create();
    expect(buttons.map(b => b.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);
    buttons[0].focus();
    const go = async (key: string) => {
      await userEvent.keyboard(`{${key}}`);
      expect(document.activeElement).toBe(buttons[grid.selected]);
      return grid.selected;
    };
    expect(await go('ArrowRight')).toBe(1);
    expect(await go('ArrowDown')).toBe(4);
    expect(await go('ArrowLeft')).toBe(3);
    expect(await go('ArrowUp')).toBe(0);
    // Not past the edges
    expect(await go('ArrowUp')).toBe(0);
    expect(await go('ArrowLeft')).toBe(0);
    await go('ArrowRight');
    await go('ArrowRight');
    expect(await go('ArrowRight')).toBe(2);
    expect(await go('a')).toBe(2);
  });

  it('can get other things later', () => {
    const { grid, stage, buttons, items } = create();
    const before = look(stage);
    grid.setItem(4, items[0]);
    grid.setItem(0, undefined);
    expect(nameOf(buttons[4])).toBe('Mana potion, 3');
    expect(nameOf(buttons[0])).toBe('Empty');
    expect(look(stage)).not.toBe(before);
  });

  it('puts the keyboard on the selected slot', async () => {
    const { grid, buttons } = create();
    grid.selected = 3;
    grid.focus();
    await vi.waitFor(() => expect(document.activeElement).toBe(buttons[3]));
  });
});

describe('RibbonTabs', () => {
  const create = (keepsFocus?: boolean) => {
    const onSelect = vi.fn();
    const tabs = new RibbonTabs(
      here(),
      [
        { value: 1, label: 'One' },
        { value: 2, label: 'Two', description: 'Number two' },
      ],
      1,
      onSelect,
      keepsFocus
    );
    const stage = mount(tabs);
    // Drawing brings the new buttons to the page
    const buttons = () => {
      stage.render();
      return [...document.querySelectorAll('button')];
    };
    return {
      tabs,
      onSelect,
      press: (name: string) =>
        buttons()
          .find(b => nameOf(b) === name)!
          .click(),
      pressed: () =>
        buttons()
          .filter(button => button.getAttribute('aria-pressed') === 'true')
          .map(nameOf),
    };
  };

  it('has one chosen part, which is in front, and says so', () => {
    const { tabs, onSelect, press, pressed } = create();
    const { size } = tabs;
    expect(pressed()).toEqual(['One']);
    press('Number two');
    expect(pressed()).toEqual(['Number two']);
    expect(tabs.selected).toBe(2);
    expect(onSelect.mock.calls).toEqual([[2]]);
    expect(tabs.size).toEqual(size);
    // The higher one is in front
    expect(tabs.selectedButton.ownPosition.y).toBe(0);
  });

  it('does not report what the code does', () => {
    const { tabs, onSelect, pressed } = create();
    tabs.selected = 2;
    expect(pressed()).toEqual(['Number two']);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it.each([true, false])('can keep the focus: %s', async keepsFocus => {
    const { tabs, press, pressed } = create(keepsFocus);
    press('Number two');
    expect(pressed()).toEqual(['Number two']);
    await new Promise(resolve => setTimeout(resolve, 150));
    const button = tabs.selectedButton.getButtonElement();
    expect(document.activeElement === button).toBe(keepsFocus);
  });
});

describe('Big buttons', () => {
  it('say everything that is on them, and have their size', () => {
    const size = new Vector(150, 42);
    const main = (detail?: string) =>
      createMainButton(here(), size, { icon: 'play', label: 'Go on', detail });
    expect(nameOf(main('Level 3').getButtonElement())).toBe('Go on - Level 3');
    expect(nameOf(main().getButtonElement())).toBe('Go on');
    expect(main('Level 3').size).toEqual(size);
    const tile = createTileButton(here(), 'levels', new Vector(52, 32), {
      label: 'Map',
    });
    expect(nameOf(tile.getButtonElement())).toBe('Map');
    expect(tile.size).toEqual(new Vector(52, 32));
  });
});
