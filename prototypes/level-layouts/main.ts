/**
 * Possible layouts for levels, to look at and to walk around in. Not part of
 * the game. `?id=html-3` picks one.
 */
import { Engine } from '@engine';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { Keyboard, KeyAction, KeyboardInputEvent, Mouse } from '@engine/input';
import { AssetsLoader } from '@engine/loaders';
import { PhysicsSimulation, StaticBody } from '@engine/physics';
import { CanvasRenderer, TickEvent } from '@engine/renderer';
import { DeviceDetection } from '@engine/utils';
import {
  CaptainClownNose,
  Character,
  CharacterGrabEvent,
  HtmlPreview,
  Player1,
} from '@game/entities';
import { GameLevelScene } from '@game/scenes';
import { fitScreen, isUprightPhone, TOUCH_KEYS } from '@game/screen';
import { getTreasure } from '@game/treasure';
import {
  createIconWordButton,
  isPhone,
  Magnifier,
  RibbonTabs,
  Sign,
  StepTrail,
} from '@gui';
import ASSETS from '@src/assets.json';
import {
  makePlatformWall,
  makeTagTile,
} from '@src/game/scenes/level/LevelBuilder';
import { makeEdgeWall } from '@src/game/scenes/level/walls';
import { getTagWidth } from '@src/game/scenes/level/LevelData';
import { PlayerTagInteraction } from '@src/game/scenes/level/PlayerTagInteraction';
import SolutionBoard from '@src/game/scenes/level/SolutionBoard';
import LEVELS from '@src/game/scenes/level/levels.json';
import { createLayouts, type Field } from './layouts';
import { beam, chain, createScenery, mast, post, TILE } from './scenery';

const query = new URLSearchParams(location.search);
const root = document.querySelector<HTMLElement>('#game')!;
const canvas = root.querySelector('canvas')!;

GlobalContext.set('viewport', new Vector(768, 512));
GlobalContext.set('deviceInfo', DeviceDetection.getDeviceInfo());
const loader = new AssetsLoader();
await loader.init(ASSETS.dynamic, ASSETS.chars as never);
GlobalContext.set('assets', loader.assets);
GlobalContext.set('chars', loader.chars);

const layouts = createLayouts(isUprightPhone() ? 'upright' : 'wide');
const layout = layouts.find(({ id }) => id === query.get('id')) ?? layouts[0];
const px = (tiles: number) => Math.round(tiles * TILE);
const at = (x: number, y: number) => new Vector(px(x), px(y));

/** Always the same tags at the same places */
let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const levels = layout.mode === 'html' ? LEVELS.htmlLevels : LEVELS.cssLevels;
interface Code {
  html: { tags: string[] };
  css?: { tags: string[] };
}
const getCode = (level: number) => levels[level - 1] as Code;
const getTags = ({ mode }: Field, level = layout.level) =>
  getCode(level)[mode]?.tags ?? [];
/** The tags should become bigger on phones, see the document */
const tagWidth = (text: string, factor = 1) =>
  (getTagWidth(text) - 4) * factor + 4;

interface Place {
  row: number;
  from: number;
  to: number;
}
const GAP = 6;
/**
 * Random places. Every tag goes to a random row that has space left, and then
 * the free space of each row is divided at random between its tags.
 */
function spread(field: Field, tags: string[], factor?: number, tries = 50) {
  const widths = tags.map(text => tagWidth(text, factor));
  const order = tags.map((_, i) => i).sort((i, j) => widths[j] - widths[i]);
  for (let i = 0; i < tries; i += 1) {
    const free = field.rows.map(([, , width]) => width * TILE - GAP);
    const inRow = field.rows.map((): number[] => []);
    const isPlaced = order.every(tag => {
      const need = widths[tag] + GAP;
      const possible = free.flatMap((room, row) => (room >= need ? [row] : []));
      if (!possible.length) return false;
      const row = possible[Math.floor(random() * possible.length)];
      free[row] -= need;
      inRow[row].splice(Math.floor(random() * (inRow[row].length + 1)), 0, tag);
      return true;
    });
    if (!isPlaced) continue;
    const places: Place[] = [];
    inRow.forEach((list, row) => {
      const cuts = list.map(() => random() * free[row]).sort((x, y) => x - y);
      let used = field.rows[row][0] * TILE + GAP;
      list.forEach((tag, j) => {
        const from = used + cuts[j];
        places[tag] = { row, from, to: from + widths[tag] };
        used += widths[tag] + GAP;
      });
    });
    return places;
  }
  return undefined;
}

/** Whether all tags fit in the right order, filled line by line from the top */
function fitsInOrder(field: Field, tags: string[], factor: number) {
  const lines = [...field.rows].sort((r, s) => r[1] - s[1] || r[0] - s[0]);
  let line = 0;
  let used = GAP;
  return tags.every(text => {
    const need = tagWidth(text, factor) + GAP;
    while (line < lines.length && used + need > lines[line][2] * TILE) {
      line += 1;
      used = GAP;
    }
    used += need;
    return line < lines.length;
  });
}

const scene = new Scene();
scene.addChild(createScenery(layout, isUprightPhone()), 0);

for (const [x, y, width, height] of layout.walls) {
  const wall = new StaticBody(at(x, y));
  wall.setColliderDimensions(new Vector(px(width), px(height)));
  scene.addChild(wall);
}
for (const field of layout.fields) {
  const isBeams = layout.platforms === 'beams';
  field.rows.forEach(([x, y, width]) => {
    const platform = makePlatformWall(at(x, y), new Vector(px(width), 1));
    if (isBeams) {
      platform.children.slice().forEach(child => child.remove());
      beam(x, y, width).forEach(part => scene.addChild(part, 100));
    }
    scene.addChild(platform, 100);
  });
  const [x, y, width] = field.floor;
  const isJetty = layout.id === 'html-1';
  scene.addChild(
    isJetty
      ? makePlatformWall(at(x, y), new Vector(px(width), 1))
      : makeEdgeWall(at(x, y), new Vector(px(width), 8)),
    50
  );
  if (isJetty) {
    // Nobody falls into the water
    const deck = new StaticBody(at(x, y).add(new Vector(0, 2)));
    deck.setColliderDimensions(new Vector(px(width), 8));
    scene.addChild(deck);
  }
}
layout.beams?.forEach(([x, y, width]) =>
  beam(x, y, width).forEach(part => scene.addChild(part, 90))
);

// The board
const { board } = layout;
const preview = new HtmlPreview(new Vector(), new Vector(...board.page), '');
const solution = new SolutionBoard(at(board.x, board.y), preview);
const [boardWidth, boardHeight] = [
  solution.width / TILE,
  solution.height / TILE,
];
const middle = board.x + boardWidth / 2;
if (board.hangs === 'posts') {
  for (const x of [board.x + 0.5, board.x + boardWidth - 1.1]) {
    if (layout.id !== 'css-1') {
      post(x, board.y + boardHeight - 0.2, board.until!).forEach(part =>
        scene.addChild(part, 20)
      );
    }
  }
  if (layout.id === 'css-1') {
    post(middle - 0.45, board.y + boardHeight - 0.2, board.until!).forEach(
      part => scene.addChild(part, 20)
    );
  }
} else if (board.hangs === 'chains') {
  for (const x of [board.x + 0.9, board.x + boardWidth - 0.9]) {
    chain(x, board.until!, board.y).forEach(part => scene.addChild(part, 20));
  }
} else if (board.hangs === 'sail') {
  scene.addChild(mast(middle, board.until!, 16), 20);
  for (const y of [board.y - 0.28, board.y + boardHeight]) {
    beam(board.x - 0.1, y, boardWidth + 0.2).forEach(part =>
      scene.addChild(part, 104)
    );
  }
}
scene.addChild(solution, 105);
const code = getCode(layout.level);
preview.setHtml(code.html.tags.join(' '), code.css?.tags.join(' ') ?? '');

// Tags
const placed = new Map<Field, Place[]>();
for (const field of layout.fields) {
  const tags = getTags(field);
  const result = spread(field, tags);
  placed.set(field, result ?? []);
  result?.forEach(({ row, from }, i) => {
    const y = field.rows[row][1] * TILE - 18;
    scene.addChild(
      makeTagTile(new Vector(Math.round(from), y), tags[i], field.mode),
      800
    );
  });
}

// Characters
/** On the lowest row that has some space without a tag */
const start = (field: Field) => {
  const taken = placed.get(field) ?? [];
  for (const [i, [x, y, width]] of field.rows.entries()) {
    for (
      let at = (x + width / 2) * TILE;
      at < (x + width) * TILE - 20;
      at += 8
    ) {
      const isFree = taken.every(
        ({ row, from, to }) => row !== i || at + 20 < from || at - 20 > to
      );
      if (isFree) return new Vector(at, y * TILE);
    }
  }
  const [x, y, width] = field.floor;
  return at(x + width / 2, y);
};
const players: Character[] = layout.fields.map((field, i) =>
  i === 0
    ? new Player1(start(field), 'PinkStar' as never)
    : new CaptainClownNose(start(field))
);
/** The pictures of the characters are not equally big */
function putFeet(player: Character, feet: Vector) {
  const { position, dimensions } = player.collider;
  const middle = player.position.x + player.width / 2;
  player.position = player.position.add(
    new Vector(feet.x - middle, feet.y - 2 - position.y - dimensions.y)
  );
  player.wakeUp();
}
players.forEach((player, i) => {
  putFeet(player, player.position);
  scene.addChild(player, 700);
  scene.addChild(player.ghost, 900);
  player.enabled = i === 0;
});
let active = 0;
const interaction = new PlayerTagInteraction(scene, players[0]);
scene.on(CharacterGrabEvent, () => interaction.handleGrab());
scene.on(TickEvent, () => interaction.update(false));
scene.on(KeyboardInputEvent, ({ key, action }) => {
  if (key !== 'Shift' || action !== KeyAction.DOWN || !players[1]) return;
  players[active].enabled = false;
  active = 1 - active;
  players[active].enabled = true;
  interaction.setPlayer(players[active]);
});

// Controls. They are always equally big on the screen, whatever the zoom is.
const [fx, fy, fw, fh] = layout.focus;
let focus = { x: px(fx), y: px(fy), width: px(fw), height: px(fh) };
const fit = () =>
  fitScreen({ width: innerWidth, height: innerHeight }, focus, {
    touch: isPhone(),
  });
const CONTROL_SIZE = isUprightPhone() ? 1.6 : isPhone() ? 1.8 : 3;
/** Phones on their side would need more space for that than there is */
const scale = Math.min(CONTROL_SIZE / fit().zoom, 2.1);
const put = (
  control: Node2D,
  position: Vector,
  { corner = false, space = Infinity } = {}
) => {
  const fitting = (space * TILE) / control.width;
  const big = new Magnifier(control, Math.min(scale, fitting));
  big.position = corner
    ? position.sub(new Vector(big.width, big.height))
    : position;
  scene.addChild(big, 600);
  return big;
};
put(
  new RibbonTabs(
    new Vector(),
    [
      { value: 'solution', label: 'Solution' },
      { value: 'result', label: 'Result' },
    ],
    'solution',
    () => undefined,
    false
  ),
  at(...layout.tabs),
  { space: layout.tabsSpace }
);
put(
  createIconWordButton(new Vector(), 'pause', {
    label: 'Menu',
    variant: 'primary',
    onClick: () => undefined,
  }),
  at(...layout.menu)
);
put(new Sign(new Vector(), `LEVEL ${layout.level}`), at(...layout.sign), {
  corner: true,
});
const step = ((layout.level - 1) % 10) + 1;
const [tx, ty, trailWidth] = layout.trail;
put(
  new StepTrail(new Vector(), {
    label: 'Levels',
    width: Math.round((trailWidth * TILE) / scale),
    prize: getTreasure(layout.mode, layout.level).picture,
    done: step - 1,
    here: step,
    on: 'rock',
  }),
  at(tx, ty).sub(new Vector(0, 7 * scale))
);

// Screen
const renderer = new CanvasRenderer(canvas, root, 1);
const buttons = document.querySelector('#touch')!;
function resize() {
  const { zoom, view, canvas: place, touchButtons } = fit();
  renderer.setZoom(zoom);
  renderer.setViewport(
    new Vector(view.width, view.height),
    new Vector(view.x, view.y)
  );
  canvas.style.left = `${place.x}px`;
  canvas.style.top = `${place.y}px`;
  buttons.replaceChildren(
    ...touchButtons.map(({ key, x, y, width, height }) => {
      const element = document.createElement('button');
      element.className = 'touch';
      element.textContent = {
        [TOUCH_KEYS.left]: '←',
        [TOUCH_KEYS.right]: '→',
        [TOUCH_KEYS.up]: '↑',
        [TOUCH_KEYS.down]: '↓',
        [TOUCH_KEYS.grab]: 'GRAB',
      }[key]!;
      element.style.cssText = `left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
      return element;
    })
  );
}
const engine = new Engine(
  new Vector(768, 512),
  renderer,
  new PhysicsSimulation(),
  [
    new Keyboard(document.documentElement),
    new Mouse(canvas, renderer.globalToLocalPoint.bind(renderer)),
  ]
);
if (query.has('today')) {
  // The level as it is in the game now, to compare
  const today = new GameLevelScene(layout.mode, layout.level, {
    finished: layout.level - 1,
    onExit: () => undefined,
  });
  ({ focus } = today);
  engine.loadScene(today, true);
} else {
  engine.loadScene(scene, true);
}
resize();
addEventListener('resize', resize);
engine.start(60, 60);

const check = () => {
  const problems: string[] = [];
  for (let level = layout.first; level < layout.first + 10; level += 1) {
    for (const field of layout.fields) {
      let failed = 0;
      for (let i = 0; i < 40; i += 1) {
        if (!spread(field, getTags(field, level), 1.7)) failed += 1;
      }
      if (failed)
        problems.push(
          `${field.mode} of level ${level}: ${failed} of 40 failed`
        );
      if (!fitsInOrder(field, getTags(field, level), 1.7)) {
        problems.push(`${field.mode} of level ${level} has no solution`);
      }
    }
  }
  return problems;
};
/** From every row to all rows above it that share some of its width */
function getJumps() {
  return layout.fields.flatMap((field, i) =>
    field.rows.map(([x, y, width]) => {
      const below = [field.floor, ...field.rows].filter(
        ([left, top, size]) =>
          top === y + 1 && left < x + width - 1 && left + size > x + 1
      )[0];
      if (!below) throw new Error(`Nothing below the row at ${x}, ${y}`);
      const from = Math.max(x, below[0]);
      const to = Math.min(x + width, below[0] + below[2]);
      return {
        field: i,
        x: ((from + to) / 2) * TILE,
        from: below[1] * TILE,
        to: y * TILE,
      };
    })
  );
}
(window as unknown as { prototype: unknown }).prototype = {
  layouts,
  layout,
  zoom: fit().zoom,
  players,
  check,
  getTags,
  getJumps,
  /** The feet of a character, in pixels */
  getFeet: (i: number) => {
    const { position, dimensions } = players[i].collider;
    return Math.round(position.y + dimensions.y);
  },
  putPlayer: (i: number, x: number, y: number) =>
    putFeet(players[i], new Vector(x, y)),
  ready: true,
};
