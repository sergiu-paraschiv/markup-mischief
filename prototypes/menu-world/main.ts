/**
 * A rough model of "all menus are one level", to judge the walks and to take
 * the pictures in docs/menu-ux. Not part of the game: nothing is loaded from
 * the server, nothing is saved, any email and password will do.
 */
import { Engine } from '@engine';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import { Keyboard, Mouse } from '@engine/input';
import { AssetsLoader, type AssetsMap } from '@engine/loaders';
import { PhysicsSimulation } from '@engine/physics';
import { CanvasRenderer, TickEvent } from '@engine/renderer';
import { DeviceDetection } from '@engine/utils';
import { FormLayout, Platform } from '@game/entities';
import { fitScreen } from '@game/screen';
import ASSETS from '@src/assets.json';
import {
  Balloon,
  FormBoard,
  MapBoard,
  MenuBoard,
  Picture,
  PictureButton,
  PlaceBoard,
  ProgressBar,
  Words,
  ICONS,
  button,
  iconButton,
} from './boards';
import { Captain, type Spot } from './captain';
import {
  createWorld,
  GROUND,
  loadShip,
  TILE,
  ROOMS,
  WORLD,
  type Ground,
} from './world';

type PlaceId = 'login' | 'main' | 'map' | 'settings' | 'profile';
type Mode = 'html' | 'css';

const PLACES: Record<
  PlaceId,
  { ground: Ground; edge: number; captainOn: 'left' | 'right'; line: string }
> = {
  login: {
    ground: 'beach',
    edge: 410,
    captainOn: 'right',
    line: 'Ahoy! Who are you?',
  },
  main: { ground: 'beach', edge: 890, captainOn: 'right', line: 'Where to?' },
  map: {
    ground: 'hill',
    edge: 1160,
    captainOn: 'left',
    line: 'The coin marks the next one',
  },
  settings: {
    ground: 'hold',
    edge: 890,
    captainOn: 'right',
    line: 'Mind your head',
  },
  profile: {
    ground: 'hold',
    edge: 1160,
    captainOn: 'left',
    line: 'All yours!',
  },
};
const CREW: [string, string, string, number, number][] = [
  ['PinkStar', 'Pink Star', 'The Crusty Crew Pink Star', 34, 34],
  ['Crabby', 'Crabby', 'The Crusty Crew Crabby', 60, 36],
  ['FierceTooth', 'Fierce Tooth', 'The Crusty Crew Fierce Tooth', 33, 34],
];

/** One piece for every ten levels */
const TREASURE: Record<Mode, string[]> = {
  html: [
    'Silver Coin',
    'Green Diamond',
    'Blue Diamond',
    'Red Diamond',
    'Golden Skull',
  ],
  css: ['Blue Potion', 'Red Potion', 'Green Bottle', 'Small Map 1', 'Idle'],
};

const TITLES: Record<PlaceId, string> = {
  login: 'Login',
  main: 'Markup Mischief',
  map: 'Map',
  settings: 'Settings',
  profile: 'Profile',
};

const query = new URLSearchParams(location.search);
const player = {
  state: query.get('state') ?? 'some',
  next: { html: 23, css: 5 } as Record<Mode, number>,
  mode: 'html' as Mode,
  crew: 'PinkStar',
  font: 'Pixel',
  style: 'Story',
  message: '',
};
const timing = {
  camera: 700,
  still: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
/** For the pictures: the time only moves when told to */
const isClean = query.has('clean');

const LEVELS = 50;
const root = document.querySelector<HTMLElement>('#game')!;
const canvas = root.querySelector('canvas')!;
const panel = document.querySelector<HTMLElement>('#panel')!;
panel.hidden = isClean;

GlobalContext.set('viewport', new Vector(768, 512));
GlobalContext.set('deviceInfo', DeviceDetection.getDeviceInfo());
const loader = new AssetsLoader();
await loader.init(ASSETS.dynamic, ASSETS.chars as never);
GlobalContext.set('assets', loader.assets);
GlobalContext.set('chars', loader.chars);
await loadShip(ASSETS.dynamic['Pirate Ship'].path);

const renderer = new CanvasRenderer(canvas, root, 1);
const scene = new Scene();
const roomsFor = () =>
  innerHeight > innerWidth
    ? 'upright'
    : DeviceDetection.getDeviceInfo().isMobile
      ? 'sideways'
      : 'computer';
let rooms: keyof typeof ROOMS = roomsFor();
let world = createWorld(ROOMS[rooms]);
const captain = new Captain('beach', 455);
const boardLayer = new Node2D();
const extras = new Node2D();
scene.addChild(world);
scene.addChild(boardLayer, 10);
scene.addChild(extras, 15);
scene.addChild(captain, 20);

let place: PlaceId = (query.get('place') as PlaceId) ?? 'login';
let confirm: Mode | undefined = (query.get('confirm') as Mode) ?? undefined;
let boards = {} as Record<PlaceId, PlaceBoard>;
let zoom = 1;
let view = new Vector(768, 512);
let camera = { from: new Vector(), to: new Vector(), start: 0, duration: 0 };
let position = new Vector();
let now = performance.now();
let walkStart = 0;
let isLoggedIn = place !== 'login';

const isPhone = () => !!GlobalContext.get('deviceInfo')?.isMobile;
const isUpright = () => innerHeight > innerWidth;
const has = (state: string) => player.state === state;
const nextLevel = (mode: Mode) =>
  has('first') ? 1 : has('done') ? LEVELS + 1 : player.next[mode];
const NAMES: Record<Mode, string> = { html: 'HTML', css: 'CSS' };

function playLabel(mode: Mode): string {
  const next = nextLevel(mode);
  if (next > LEVELS) return `${NAMES[mode]}: all done!`;
  return next === 1 ? `Start ${NAMES[mode]}` : `${NAMES[mode]} level ${next}`;
}

function createBoards(): Record<PlaceId, PlaceBoard> {
  const maxWidth = isPhone()
    ? isUpright()
      ? 270
      : 420
    : isUpright()
      ? 210
      : 360;
  const text = (content: string) => new Words(content, maxWidth);
  const back = () => goTo('main');
  // The only place that can be reached without an account
  const leaveSettings = () => goTo(isLoggedIn ? 'main' : 'login');

  const login = new FormBoard(
    new FormLayout(new Vector(0, 0), {
      title: ' ',
      inputs: [
        {
          key: 'email',
          placeholder: 'Email',
          type: 'email',
          width: 200,
          autofocus: true,
        },
        {
          key: 'password',
          placeholder: 'Password',
          type: 'password',
          width: 200,
        },
      ],
      mainAction: { label: 'Login', onAction: () => goTo('main') },
      secondaryActions: [
        { label: 'Register', onAction: () => undefined },
        { label: 'Settings', onAction: () => goTo('settings') },
      ],
    }),
    'Login'
  );

  const other: Mode = player.mode === 'html' ? 'css' : 'html';
  const first =
    nextLevel(player.mode) > LEVELS && nextLevel(other) <= LEVELS
      ? other
      : player.mode;
  const second: Mode = first === 'html' ? 'css' : 'html';
  const mainRows: Node2D[][] = [];
  let mainFocus: PictureButton | ReturnType<typeof button> | undefined;
  if (has('closed')) {
    mainFocus = button('Check again', () => undefined);
    mainRows.push([text('The levels are closed right now.')], [mainFocus]);
  } else if (has('offline')) {
    mainFocus = button('Try again', () => undefined);
    mainRows.push(
      [text('Could not load your progress.')],
      [text('This is what this computer remembers:')],
      [
        mainFocus,
        button(
          `Continue - ${playLabel(first)}`,
          () => play(first, nextLevel(first)),
          'secondary'
        ),
      ]
    );
  } else if (nextLevel(first) > LEVELS) {
    mainRows.push([text('All 100 levels finished!')]);
  } else {
    if (has('unsaved'))
      mainRows.push([text('2 levels are not saved yet. Will try again.')]);
    const isFresh = nextLevel(first) === 1;
    mainFocus = button(
      isFresh ? playLabel(first) : `Continue - ${playLabel(first)}`,
      () => play(first, nextLevel(first))
    );
    mainRows.push([mainFocus]);
    if (nextLevel(second) <= LEVELS) {
      mainRows.push([
        button(
          playLabel(second),
          () => play(second, nextLevel(second)),
          'secondary'
        ),
      ]);
    }
  }
  const mapButton = iconButton(ICONS.map, 'Map', () => goTo('map'));
  mainRows.push([
    mapButton,
    iconButton(ICONS.settings, 'Settings', () => goTo('settings')),
    iconButton(ICONS.profile, 'Profile', () => goTo('profile')),
  ]);
  mainRows.push([
    text('student@example.com'),
    button('Log out', () => goTo('login'), 'text'),
  ]);
  const main = new MenuBoard({
    title: 'Markup Mischief',
    hasLogo: true,
    rows: mainRows,
    maxWidth,
    autofocus: mainFocus ?? mapButton,
  });

  const modes = (['html', 'css'] as Mode[]).map(mode => {
    const count = `${NAMES[mode]} ${nextLevel(mode) - 1}/${LEVELS}`;
    const isShown = mode === player.mode;
    return button(
      count,
      () => {
        player.mode = mode;
        rebuild();
      },
      isShown ? 'primary' : 'secondary',
      isShown
    );
  });
  const map = new MapBoard({
    levels: LEVELS,
    next: nextLevel(player.mode),
    columns: isUpright() ? 5 : 10,
    isClosed: has('closed'),
    treasure: TREASURE[player.mode],
    header: modes,
    back,
    play: level => play(player.mode, level),
  });

  const pick = <T extends 'font' | 'style'>(key: T, options: string[]) =>
    options.map(option =>
      button(
        option,
        () => {
          player[key] = option;
          rebuild();
        },
        player[key] === option ? 'primary' : 'secondary',
        player[key] === option
      )
    );
  const crew = CREW.map(([id, name, asset, width, height]) => {
    const frame = loader.assets[asset].animations['Idle'].frames[0].texture;
    const picture = new Picture(asset, 'Idle', {
      x: Math.floor((frame.width - width) / 2),
      y: 64 - height + 2,
      width,
      height: height - 2,
    });
    return new PictureButton(
      new Vector(64, 42),
      picture,
      player.crew === id ? 'primary' : 'secondary',
      name,
      () => {
        player.crew = id;
        rebuild();
      }
    );
  });
  const settings = new MenuBoard({
    title: 'Settings',
    wood: 'secondary',
    maxWidth,
    back: leaveSettings,
    autofocus: crew[CREW.findIndex(([id]) => id === player.crew)],
    rows: [
      crew,
      [text('Font'), ...pick('font', ['Pixel', 'Crisp'])],
      [text('Game'), ...pick('style', ['Story', 'Minimal'])],
    ],
  });

  let profile: MenuBoard;
  if (confirm) {
    const mode = confirm;
    const cancel = button('Cancel', () => {
      confirm = undefined;
      rebuild();
    });
    profile = new MenuBoard({
      title: 'Start over',
      wood: 'secondary',
      maxWidth,
      autofocus: cancel,
      back: () => {
        confirm = undefined;
        rebuild();
      },
      rows: [
        [
          new Words(
            `You finished ${nextLevel(mode) - 1} ${NAMES[mode]} levels. Going back to level 1 cannot be undone.`,
            Math.min(maxWidth, isPhone() ? 400 : 200)
          ),
        ],
        [
          cancel,
          button(
            `Reset ${NAMES[mode]}`,
            () => {
              player.next[mode] = 1;
              confirm = undefined;
              rebuild();
            },
            'secondary'
          ),
        ],
      ],
    });
  } else {
    const progress = (mode: Mode) => {
      const done = nextLevel(mode) - 1;
      return [
        text(NAMES[mode]),
        new ProgressBar(110, done / LEVELS),
        text(`${done} of ${LEVELS}`),
      ];
    };
    const resets = (['html', 'css'] as Mode[])
      .filter(mode => nextLevel(mode) > 1)
      .map(mode =>
        button(
          `Reset ${NAMES[mode]}`,
          () => {
            confirm = mode;
            rebuild();
          },
          'secondary'
        )
      );
    const logOut = button('Log out', () => goTo('login'));
    profile = new MenuBoard({
      title: 'Profile',
      wood: 'secondary',
      maxWidth,
      back,
      rows: [
        [text('student@example.com')],
        progress('html'),
        progress('css'),
        ...(resets.length ? [resets] : []),
        [logOut],
      ],
    });
  }
  return { login, main, map, settings, profile };
}

function captainSpot(id: PlaceId): Spot {
  const { ground, edge, captainOn } = PLACES[id];
  if (isUpright()) {
    return {
      ground,
      x: boards[id].ownPosition.x + Math.floor(boards[id].width / 2),
    };
  }
  return { ground, x: edge + (captainOn === 'right' ? 32 : -32) };
}

/** What has to be on screen: the board, and the captain if there is space */
function getFocus(id: PlaceId) {
  const board = boards[id];
  const { x, y } = board.ownPosition;
  const ground = GROUND[PLACES[id].ground];
  const beside = isUpright() ? 0 : 60;
  const onLeft = PLACES[id].captainOn === 'left';
  return {
    x: x - 6 - (onLeft ? beside : 0),
    y: y - 6,
    width: board.width + 12 + beside,
    height: ground + 8 - (y - 6),
  };
}

function rebuild(): void {
  boardLayer.removeAllChildren();
  boards = createBoards();
  for (const id of Object.keys(PLACES) as PlaceId[]) {
    const { ground, edge, captainOn } = PLACES[id];
    const board = boards[id];
    const left = captainOn === 'right' ? edge - board.width : edge;
    board.position = new Vector(
      left,
      GROUND[ground] - board.height - (isUpright() ? 52 : 10)
    );
    boardLayer.addChild(createPosts(board, GROUND[ground]));
    boardLayer.addChild(board);
    board.isInUse = id === place;
  }
  closeOthers();
  dressUp();
  fit();
  focusSoon(place);
}

/** Only one menu at a time can be read. The others wait as a sign. */
function closeOthers(): void {
  if (query.has('world')) return;
  for (const id of Object.keys(PLACES) as PlaceId[]) {
    if (id !== place && !boards[id].isClosed) boards[id].close(TITLES[id]);
  }
}

/** A closed board gets its controls back */
function open(id: PlaceId): void {
  if (!boards[id].isClosed) return;
  const board = createBoards()[id];
  board.position = boards[id].ownPosition;
  boardLayer.removeChild(boards[id]);
  boards[id] = board;
  boardLayer.addChild(board);
}

function createPosts(board: PlaceBoard, ground: number): Node2D {
  const posts = new Node2D();
  const post = loader.assets['Palm Tree Island'].tilemaps['Objects'].get(10)!;
  const { x, y } = board.ownPosition;
  for (const left of [x + 20, x + board.width - 52]) {
    for (let top = ground - TILE; top > ground - 80 && top > y; top -= TILE) {
      const sprite = new AnimatedSprite(
        {
          duration: 1000,
          frames: [{ texture: post, duration: 1000 }],
          direction: 0,
          repeat: 0,
          repeatTimes: 0,
        },
        new Vector(left + 12, top)
      );
      posts.addChild(sprite);
    }
  }
  return posts;
}

/** Things that depend on the player: the chosen character and the treasure */
function dressUp(): void {
  extras.removeAllChildren();
  const assets = GlobalContext.get<AssetsMap>('assets');
  const add = (asset: string, name: string, x: number, y: number) => {
    const sprite = new AnimatedSprite(
      assets[asset].animations[name],
      new Vector(x, y)
    );
    extras.addChild(sprite);
    return sprite;
  };
  const crew = CREW.find(([id]) => id === player.crew)!;
  const width = assets[crew[2]].animations['Idle'].frames[0].texture.width;
  add(
    crew[2],
    'Idle',
    boards.main.ownPosition.x - 22 - width / 2,
    GROUND.beach - 64
  ).flipH = true;
  // The other two are somewhere else on the island
  const others = CREW.filter(other => other !== crew);
  for (const [i, x, ground] of [
    [0, 1586, GROUND.hill],
    [1, 1442, GROUND.hold],
  ] as const) {
    const [, , asset] = others[i];
    // Not in front of a sign: those are bigger on phones
    const sign = boards[ground === GROUND.hill ? 'map' : 'profile'];
    if (x - 24 < sign.ownPosition.x + sign.width) continue;
    const half = assets[asset].animations['Idle'].frames[0].texture.width / 2;
    add(asset, 'Idle', x - half, ground - 64);
  }

  // One piece of treasure for every ten levels
  const treasure = [...TREASURE.html, ...TREASURE.css];
  const pieces = [nextLevel('html') - 1, nextLevel('css') - 1].map(done =>
    Math.floor(done / 10)
  );
  const right = 1160 + boards.profile.width;
  const hasShelves = right + 144 < 48.5 * TILE;
  for (const y of hasShelves ? [-118, -78] : []) {
    extras.addChild(
      new Platform(new Vector(right + 10, GROUND.hold + y), new Vector(134, 1))
    );
  }
  treasure.forEach((name, i) => {
    if (!hasShelves) return;
    const isFound = i % 5 < pieces[Math.floor(i / 5)];
    const x = right + 24 + (i % 5) * 23 + (name === 'Idle' ? 6 : 0);
    const y =
      GROUND.hold - 128 + Math.floor(i / 5) * 40 - (name === 'Idle' ? 8 : 0);
    const sprite = add('Pirate Treasure', name, x - 32, y - 32);
    if (!isFound) {
      sprite.fillColor = 'rgba(51, 50, 61, 0.35)';
    }
  });

  const { line, captainOn } = PLACES[place];
  const balloon = new Balloon(
    confirm ? 'Are you sure?' : line,
    captainOn === 'right'
  );
  const spot = captainSpot(place);
  const space = isUpright() || isPhone() ? 0 : view.x / 2;
  const { x: centre } = centreOf(place);
  const left = captainOn === 'right' ? spot.x - 6 : spot.x + 6 - balloon.width;
  const fits =
    space > 0 &&
    left > centre - space + 4 &&
    left + balloon.width < centre + space - 4;
  if (fits && !captain.isWalking) {
    balloon.position = new Vector(
      left,
      GROUND[PLACES[place].ground] - 36 - balloon.height
    );
    extras.addChild(balloon);
  }
}

function centreOf(id: PlaceId): Vector {
  const { x, y, width, height } = getFocus(id);
  return new Vector(x + width / 2, y + height / 2);
}

/** One zoom for the whole world, so that the pixels never change their size */
function fit(): void {
  const screen = { width: innerWidth, height: innerHeight };
  if (query.has('world')) {
    zoom = Number(query.get('world')) || 1;
    view = new Vector(WORLD.width, WORLD.height);
  } else {
    zoom = Math.min(
      ...(Object.keys(PLACES) as PlaceId[]).map(
        id =>
          fitScreen(screen, getFocus(id), {
            wholePixels: true,
            maxZoom: 5,
            devicePixelRatio,
          }).zoom
      )
    );
    view = new Vector(
      Math.ceil(screen.width / zoom),
      Math.ceil(screen.height / zoom)
    );
    if (!isMoving()) position = centreOf(place);
  }
  renderer.setZoom(zoom);
  renderer.setViewport(view, origin());
}

const origin = () =>
  query.has('world')
    ? new Vector(WORLD.x, WORLD.y)
    : new Vector(
        Math.round(position.x - view.x / 2),
        Math.round(position.y - view.y / 2)
      );
const isMoving = () => now < camera.start + camera.duration;

function goTo(id: PlaceId): void {
  boards[place].isInUse = false;
  place = id;
  if (id !== 'settings') isLoggedIn = id !== 'login';
  confirm = undefined;
  // Usable from the first moment, wherever the captain is
  open(id);
  boards[id].isInUse = true;
  const spot = captainSpot(id);
  if (timing.still || player.style === 'Minimal') {
    captain.walkTo(spot, now);
    finish();
  } else {
    walkStart = now;
    const walk = captain.walkTo(spot, now);
    camera = {
      from: position,
      to: centreOf(id),
      start: now,
      duration: timing.camera,
    };
    document.querySelector('#timing')!.textContent =
      `Last walk: ${Math.round(walk)} ms`;
  }
  dressUp();
  focusSoon(id);
}

/** The real buttons are only on the page after the next drawing */
function focusSoon(id: PlaceId, triesLeft = 30): void {
  if (id !== place || boards[id].hasFocus || triesLeft === 0) return;
  boards[id].focus();
  requestAnimationFrame(() => focusSoon(id, triesLeft - 1));
}

/** Any key or press that is not on a control ends the walk */
function finish(): void {
  captain.jumpToEnd();
  captain.face(!isUpright() && PLACES[place].captainOn === 'right');
  camera.duration = 0;
  position = centreOf(place);
  closeOthers();
  dressUp();
}

function play(mode: Mode, level: number): void {
  player.mode = mode;
  const cover = document.createElement('button');
  cover.textContent = `${NAMES[mode]} level ${level} starts here, at once. Click to come back.`;
  cover.style.cssText =
    'position:fixed;inset:0;z-index:4000;border:0;background:#33323d;color:#fff;font:20px sans-serif';
  cover.onclick = () => {
    cover.remove();
    boards[place].focus();
  };
  document.body.append(cover);
  cover.focus();
}

scene.on(TickEvent, ({ currentTime }: TickEvent) => {
  now = currentTime;
  const wasWalking = captain.isWalking;
  captain.update(now);
  if (wasWalking && !captain.isWalking) {
    captain.face(!isUpright() && PLACES[place].captainOn === 'right');
    dressUp();
  }
  if (camera.duration > 0) {
    const t = Math.min(1, Math.max(0, (now - camera.start) / camera.duration));
    const eased = t * t * (3 - 2 * t);
    position = camera.from.add(camera.to.sub(camera.from).mul(eased));
    if (t === 1) {
      camera.duration = 0;
      closeOthers();
    }
  }
  world.isVisible =
    captain.isVisible =
    extras.isVisible =
      player.style !== 'Minimal';
  // The engine can only move the view together with resizing the canvas
  renderer['origin'] = origin();
});

/** Another place that can be seen can also be clicked */
canvas.addEventListener(
  'mousedown',
  event => {
    // Nobody can aim at a sign that moves: the first press only ends the walk
    const wasMoving = isMoving();
    if (captain.isWalking || wasMoving) finish();
    if (wasMoving) return;
    const { x, y } = renderer.globalToLocalPoint(new Vector(event.x, event.y));
    for (const id of Object.keys(PLACES) as PlaceId[]) {
      const { ownPosition, width, height } = boards[id];
      const isOn =
        x >= ownPosition.x &&
        x <= ownPosition.x + width &&
        y >= ownPosition.y &&
        y <= ownPosition.y + height;
      if (isOn && id !== place && (id === 'login') === (place === 'login')) {
        event.stopImmediatePropagation();
        goTo(id);
        return;
      }
    }
  },
  true
);

window.addEventListener('keydown', event => {
  if ((captain.isWalking || isMoving()) && now > walkStart + 50) finish();
  if (event.key === 'Escape') {
    boards[place].back?.();
    return;
  }
  const direction = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[event.key];
  const { buttons } = boards[place];
  const current = buttons.find(
    b => b.getButtonElement() === document.activeElement
  );
  if (!direction || buttons.length === 0) return;
  event.preventDefault();
  if (!current) {
    boards[place].focus();
    return;
  }
  const middle = (b: (typeof buttons)[0]) => b.position.add(b.size.div(2));
  const from = middle(current);
  let best: (typeof buttons)[0] | undefined;
  let bestCost = Infinity;
  for (const candidate of buttons) {
    const way = middle(candidate).sub(from);
    const ahead = way.x * direction[0] + way.y * direction[1];
    const aside =
      Math.abs(way.x * direction[1]) + Math.abs(way.y * direction[0]);
    if (candidate !== current && ahead > 4 && ahead + 3 * aside < bestCost) {
      best = candidate;
      bestCost = ahead + 3 * aside;
    }
  }
  best?.getButtonElement().focus({ preventScroll: true });
});

window.addEventListener('resize', () => {
  if (rooms !== roomsFor()) {
    rooms = roomsFor();
    scene.removeChild(world);
    world = createWorld(ROOMS[rooms]);
    scene.addChild(world);
  }
  rebuild();
  finish();
});

for (const [id, read, write] of [
  ['run', () => captain.runSpeed, (v: number) => (captain.runSpeed = v)],
  ['camera', () => timing.camera, (v: number) => (timing.camera = v)],
  [
    'longest',
    () => captain.longestWalk,
    (v: number) => (captain.longestWalk = v),
  ],
] as const) {
  const input = document.querySelector<HTMLInputElement>(`#${id}`)!;
  const output = input.parentElement!.querySelector('output')!;
  input.value = output.textContent = `${read()}`;
  input.oninput = () => {
    write(Number(input.value));
    output.textContent = input.value;
  };
}
const still = document.querySelector<HTMLInputElement>('#still')!;
still.checked = timing.still;
still.onchange = () => (timing.still = still.checked);
const state = document.querySelector<HTMLSelectElement>('#state')!;
state.value = player.state;
state.onchange = () => {
  player.state = state.value;
  rebuild();
};

rebuild();
captain.walkTo(captainSpot(place), now);
finish();
const physics = new PhysicsSimulation();
const engine = new Engine(new Vector(768, 512), renderer, physics, [
  new Keyboard(document.documentElement),
  new Mouse(canvas, renderer.globalToLocalPoint.bind(renderer)),
]);
engine.loadScene(scene);
fit();
renderer.start(60);
/** A real level in the same window, to compare what it costs */
async function loadLevel(mode: Mode, level: number) {
  const { GameLevelScene } = await import('@game/scenes');
  const levelScene = new GameLevelScene(mode, level);
  physics.start(60);
  engine.loadScene(levelScene, true);
  return levelScene;
}
Object.assign(window, {
  prototype: {
    boards: () => boards,
    loadLevel,
    spot: captainSpot,
    get place() {
      return place;
    },
    goTo,
    finish,
    player,
    rebuild,
    captain,
    renderer,
    set confirm(mode: Mode | undefined) {
      confirm = mode;
    },
    get isBusy() {
      return captain.isWalking || isMoving();
    },
  },
});
