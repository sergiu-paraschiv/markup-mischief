import { Vector } from '@engine/core';
import {
  Balloon,
  BAR_COLORS,
  BAR_ICONS,
  Checkbox,
  crop,
  OutlinedWindow,
  OutlineGroup,
  Panel,
  ProgressBar,
  Ribbon,
  RibbonTabs,
  Sign,
  SlotGrid,
  StepTrail,
  Text,
  Window,
  type BarColor,
  type FrameStyle,
  type StepTrailOptions,
} from '@gui';
import type { Page } from '../Page';
import { getTreasure } from '../treasure';

const here = () => new Vector();
const STYLES: FrameStyle[] = [
  'green',
  'yellow',
  'paper',
  'map',
  'white',
  'scroll',
];

export const panelsPage: Page = {
  id: 'panels',
  name: 'Panels and signs',
  about:
    'Wood and paper of any size. Very low and very narrow ones have art of their own. A sign is a paper with a few words. An outline goes around everything that is in it.',
  code: `const board = new Panel(position, new Vector(80, 60), 'green')
board.addChild(...)
new Sign(position, 'VOLUME', { width: 70 })
new OutlineGroup(position, size, [board, sign])`,
  build: () => [
    ...STYLES.map(style => ({
      caption: style,
      node: new Panel(here(), new Vector(86, 70), style),
    })),
    ...STYLES.map((style, i) => ({
      caption: i === 0 ? 'low and narrow' : '',
      isFirst: i === 0,
      node: new Panel(here(), new Vector(52, 14), style),
    })),
    ...STYLES.map(style => ({
      caption: '',
      node: new Panel(here(), new Vector(14, 60), style),
    })),
    {
      caption: 'signs',
      isFirst: true,
      node: new Sign(here(), 'VOLUME'),
    },
    { caption: '', node: new Sign(here(), 'SETTINGS', { style: 'map' }) },
    {
      caption: '',
      node: new Sign(here(), 'Regular', {
        textStyle: 'regular',
        width: 80,
        height: 24,
      }),
    },
    {
      caption: 'outline',
      node: new OutlineGroup(here(), new Vector(90, 50), [
        new Panel(new Vector(0, 0), new Vector(60, 44), 'yellow'),
        new Panel(new Vector(50, 20), new Vector(40, 30), 'map'),
      ]),
    },
  ],
};

export const balloonsPage: Page = {
  id: 'balloons',
  name: 'Speech balloons',
  about:
    'What somebody says. Longer texts get more lines. The tail points at who is speaking and leans to the middle. It can also be at a side.',
  code: `const balloon = new Balloon(position, 'Where to?', { maxWidth: 80 })
balloon.pointTo(12)   // from the left side of the balloon`,
  build: () => {
    const pointing = (text: string, x: number, maxWidth?: number) => {
      const balloon = new Balloon(here(), text, { maxWidth });
      balloon.pointTo(x);
      return balloon;
    };
    return [
      { caption: 'from the left', node: pointing('Where to?', 8) },
      { caption: 'from the right', node: pointing('Where to?', 56) },
      { caption: 'short', node: pointing('Ahoy!', 14) },
      {
        caption: 'more lines',
        isFirst: true,
        node: pointing('The coin marks the next one', 8, 90),
      },
      {
        caption: 'narrow',
        node: pointing('The coin marks the next one', 60, 66),
      },
      { caption: 'tail stays below', node: pointing('Out of reach', 999) },
      {
        caption: 'at the side',
        node: new Balloon(here(), 'Over here!', { tail: 'left' }),
      },
    ];
  },
};

export const windowsPage: Page = {
  id: 'windows',
  name: 'Windows',
  about:
    'A board with a title and buttons in its corners. The content goes into the free space inside. Texts behind a window are hidden, also those that the browser draws.',
  code: `const window = new Window(position, new Vector(160, 110), {
  style: 'green',      // or 'yellow'
  title: 'SETTINGS',
  paper: 'paper',
  onClose: () => close(),
  onBack: () => back(),
})
window.content.addChild(...)
// As big as its content, with a light line around everything
new OutlinedWindow(position, contentSize, {
  title: 'SETTINGS',
  second: { content, place: 'right' },   // another board, or 'below'
  ribbon: [{ text: 'EXIT', onClick: () => exit() }],
})`,
  build: log => {
    const plain = new Window(here(), new Vector(150, 110), {
      title: 'OPTIONS',
      onClose: () => log('Window closed'),
    });
    ['Music', 'Sounds'].forEach((label, i) =>
      plain.content.addChild(
        new Checkbox(new Vector(20, 10 + i * 34), {
          label,
          isChecked: i === 0,
          variant: 'secondary',
          onChange: isOn => log(`${label}: ${isOn ? 'on' : 'off'}`),
        })
      )
    );
    const paper = new Window(here(), new Vector(150, 110), {
      style: 'yellow',
      paper: 'paper',
      onBack: () => log('Back'),
      onClose: () => log('Window closed'),
    });
    const text = new Text('With paper');
    text.isReadAloud = true;
    text.position = new Vector(8, 8);
    paper.content.addChild(text);
    const outlined = new OutlinedWindow(here(), new Vector(110, 40), {
      style: 'yellow',
      title: 'OUTLINED',
      paper: 'paper',
      onBack: () => log('Back'),
    });
    outlined.content.addChild(new Text('As big as this'));
    const logo = new Text('Logo', 1, 'hero');
    const withLogo = new OutlinedWindow(here(), new Vector(90, 40), {
      paper: 'paper',
      logo,
    });
    return [
      ...[
        { caption: 'Green, with a title', node: plain },
        { caption: 'Yellow, with paper', node: paper },
      ].map(({ caption, node }) => ({
        // The title and the buttons stick out
        caption,
        node: withMargin(node),
      })),
      { caption: 'With an outline', node: outlined },
      { caption: 'With a logo', node: withLogo },
      ...(['right', 'below'] as const).map(place => ({
        caption: `Second board: ${place}`,
        node: new OutlinedWindow(here(), new Vector(70, 40), {
          title: 'TWO',
          second: { content: new Sign(here(), 'MORE'), place },
          ribbon: [{ text: 'EXIT', onClick: () => log('Exit') }],
        }),
      })),
    ];
  },
};

/** Leaves space for what sticks out of a window */
function withMargin(window: Window) {
  const margin = new Vector(10, 18);
  window.position = margin;
  return new OutlineGroup(
    here(),
    window.size.add(margin).add(margin),
    [window],
    'transparent'
  );
}

export const ribbonsPage: Page = {
  id: 'ribbons',
  name: 'Ribbons and banners',
  about:
    'For titles, or for a few choices in one piece. A banner has one line. A scroll is a tall paper. Each section can go up or down, lie over or under the one before it, and be a button.',
  code: `new Ribbon(position, 'ITEMS')
new Ribbon(position, [
  { text: 'INFO', onClick: () => info() },
  { text: 'EXIT', step: 'down', onClick: () => exit() },
], { start: 'torn' })
new Ribbon(position, [{ text: 'LEVELS', icon: 'levels' }], {
  style: 'scroll', height: 50,
})
new RibbonTabs(position, [
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
], 'html', mode => show(mode))`,
  build: log => {
    const button = (text: string) => ({
      text,
      onClick: () => log(`${text} pressed`),
    });
    return [
      { caption: 'folded', node: new Ribbon(here(), 'ITEMS') },
      {
        caption: 'tails up',
        node: new Ribbon(here(), 'ITEMS', { tails: 'up' }),
      },
      {
        caption: 'torn',
        node: new Ribbon(here(), 'TORN', { start: 'torn', end: 'torn' }),
      },
      {
        caption: 'cut',
        node: new Ribbon(here(), 'CUT', { start: 'cut', end: 'cut' }),
      },
      {
        caption: 'sections as buttons',
        node: new Ribbon(
          here(),
          [
            button('INFO'),
            { ...button('EXIT'), step: 'down' },
            { ...button('LOCKED'), step: 'up', isDisabled: true },
          ],
          { start: 'torn' }
        ),
      },
      {
        caption: 'over and under',
        node: new Ribbon(here(), [
          { text: 'GAME' },
          { text: 'OVER', step: 'up', isInFront: true },
          { text: 'AGAIN', step: 'down', isInFront: true },
        ]),
      },
      {
        caption: 'scroll',
        node: new Ribbon(
          here(),
          [
            { ...button('LEVELS'), icon: 'levels' },
            { ...button('BOSS'), icon: 'skull', step: 'down' },
          ],
          { style: 'scroll', start: 'torn' }
        ),
      },
      {
        caption: 'other scrolls',
        node: new Ribbon(here(), 'ONE', { style: 'scroll', height: 30 }),
      },
      {
        caption: '',
        node: new Ribbon(
          here(),
          [
            { text: 'A' },
            { text: 'B', step: 'up', isInFront: true },
            { text: 'C', step: 'down', isInFront: true },
          ],
          { style: 'scroll', height: 70, tails: 'up', end: 'torn' }
        ),
      },
      ...(['left', 'right'] as const).map((side, i) => ({
        caption: `tabs, ${side} one`,
        isFirst: i === 0,
        node: new RibbonTabs(
          here(),
          [
            { value: 'left', label: 'HTML 22/50' },
            { value: 'right', label: 'CSS 4/50' },
          ],
          side,
          value => log(`Tab: ${value}`)
        ),
      })),
    ];
  },
};

export const barsPage: Page = {
  id: 'bars',
  name: 'Progress bars',
  about:
    'For health, time or how much is loaded. Players cannot change them. A bar that is not quite full never looks full, and one that is not quite empty never looks empty.',
  code: `const bar = new ProgressBar(position, {
  label: 'Health', value: 60, max: 100,
  icon: 'heart',       // without it the bar is small
  color: 'red',
  length: 96,          // in pixels of the art
})
bar.value = 40`,
  build: () => [
    ...BAR_ICONS.map((icon, i) => ({
      caption: icon,
      node: new ProgressBar(here(), {
        label: icon,
        icon,
        length: 96,
        value: 90 - 20 * i,
        color: (['red', 'yellow', 'blue', 'yellow', 'green'] as const)[i],
      }),
    })),
    ...(Object.keys(BAR_COLORS) as BarColor[]).map((color, i) => ({
      caption: color,
      isFirst: i === 0,
      node: new ProgressBar(here(), {
        label: color,
        color,
        length: 50,
        value: 70,
        isRound: i % 2 === 1,
      }),
    })),
    ...[0, 1, 50, 99, 100].map((value, i) => ({
      caption: `${value}`,
      isFirst: i === 0,
      node: new ProgressBar(here(), { label: `${value}`, value, length: 40 }),
    })),
  ],
};

export const trailsPage: Page = {
  id: 'trails',
  name: 'Trails',
  about:
    'Steps on the way to a prize, which is a shadow until all of them are done. Not for the player to change. There are colors for paper and for the dark rock around levels.',
  code: `const trail = new StepTrail(position, {
  label: 'Levels to the potion',
  width: 170,          // in pixels of the art
  prize: picture,      // up to 20 pixels wide
  done: 3,
  here: 4,             // gets a white edge
  on: 'paper',         // or 'rock'
})
trail.done = 4`,
  build: () => {
    const [{ picture: potion }, , , { picture: map }] = getTreasure();
    // Without the empty space that the slots need
    const smallPotion = crop(potion, 9, 5, 7, 13);
    const smallMap = crop(map, 5, 5, 15, 15);
    const create = (options: Partial<StepTrailOptions>) =>
      new StepTrail(here(), {
        label: 'Levels to the prize',
        width: 170,
        prize: smallPotion,
        ...options,
      });
    const rock = new Panel(here(), new Vector(170, 34), 'green');
    const trail = create({
      done: 2,
      here: 3,
      width: 150,
      prize: smallMap,
      on: 'rock',
    });
    trail.position = new Vector(10, 10);
    rock.addChild(trail);
    return [
      { caption: 'nothing done', node: create({}) },
      { caption: 'three done', isFirst: true, node: create({ done: 3 }) },
      {
        caption: 'at the third step',
        isFirst: true,
        node: create({ done: 2, here: 3 }),
      },
      { caption: 'all done', isFirst: true, node: create({ done: 10 }) },
      {
        caption: 'five steps',
        isFirst: true,
        node: create({ done: 2, steps: 5, width: 90, prize: smallMap }),
      },
      { caption: 'for rock', isFirst: true, node: rock },
    ];
  },
};

export const slotsPage: Page = {
  id: 'slots',
  name: 'Item slots',
  about:
    'For things that the player has. One is selected. Tab goes to the grid, and the arrow keys go from slot to slot.',
  code: `const slots = new SlotGrid(position, {
  columns: 3, rows: 2,
  items: [{ name: 'Potion', picture, count: 3 }],
  selected: 0,
  onSelect: (index, item) => show(item),
})
slots.setItem(4, item)`,
  build: log => {
    const items = getTreasure();
    return [
      {
        caption: 'try it',
        node: new SlotGrid(here(), {
          columns: 3,
          rows: 2,
          items,
          onSelect: (index, item) =>
            log(`Slot ${index + 1}: ${item?.name ?? 'empty'}`),
        }),
      },
      {
        caption: 'one row',
        node: new SlotGrid(here(), {
          columns: 3,
          rows: 1,
          items: [undefined, items[1]],
          selected: 1,
        }),
      },
      {
        caption: 'one slot',
        node: new SlotGrid(here(), { columns: 1, rows: 1, selected: -1 }),
      },
      {
        caption: 'one column',
        node: new SlotGrid(here(), { columns: 1, rows: 3, selected: 2 }),
      },
    ];
  },
};
