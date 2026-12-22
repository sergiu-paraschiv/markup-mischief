/** Draws the places with the art of the game */
import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import type { AssetsMap, Texture } from '@engine/loaders';
import type { AnyContext2D } from '@engine/utils';
import { createTexture, crop } from '@gui';
import Sky from '@src/game/scenes/menu/island/Sky';
import {
  getFittingTile,
  getPlaceInSheet,
} from '@src/game/scenes/menu/island/terrain';
import type { Layout, Test } from './layouts';

export const TILE = 32;
const at = (x: number, y: number) =>
  new Vector(Math.round(x * TILE), Math.round(y * TILE));
/** Drawn around the focus, for screens with other proportions */
const AROUND = { left: 14, right: 40, top: -24, bottom: 34 };

const ISLAND = 'Palm Tree Island';
const SHIP = 'Pirate Ship Decorations';
const MERCHANT = 'Merchant Ship';
const TRAPS = 'Shooter Traps';
const asset = (name: string) => GlobalContext.get<AssetsMap>('assets')[name];

const tile = (set: string, id: number, x: number, y: number) =>
  new Sprite(asset(ISLAND).tilemaps[set].get(id), new Vector(x, y));

function shipTile(id: number, firstRow: number, x: number, y: number) {
  const picture = asset('Pirate Ship').pictures?.['Background'];
  const { row, column } = getPlaceInSheet(id);
  return new Sprite(
    picture &&
      crop(picture, (column + 1) * TILE, (firstRow + row) * TILE, TILE, TILE),
    new Vector(x, y)
  );
}

/** Where things stand in the pictures of each file: the middle, and the feet */
const CELLS: Record<string, [center: number, feet: number]> = {
  [SHIP]: [48, 64],
  [MERCHANT]: [48, 64],
  [TRAPS]: [48, 64],
  [`${ISLAND} Chest`]: [32, 51],
  [`${ISLAND} Flag`]: [24, 109],
  [`${ISLAND} Ship Helm`]: [32, 49],
  'Pirate Treasure': [32, 38],
};

/** Something that stands at a place, given in tiles */
function thing(
  file: string,
  name: string,
  x: number,
  y: number,
  { frame, speed = 0.5 }: { frame?: number; speed?: number } = {}
): Node2D {
  const [center, feet] = CELLS[file];
  const animation = asset(file).animations[name];
  if (!animation) throw new Error(`No ${name} in ${file}`);
  const at = new Vector(
    Math.round(x * TILE - center),
    Math.round(y * TILE - feet)
  );
  if (frame !== undefined) {
    return new Sprite(animation.frames[frame].texture, at);
  }
  const sprite = new AnimatedSprite(animation, at);
  sprite.animationSpeed = speed;
  return sprite;
}

const barrel = (x: number, y: number) =>
  thing(MERCHANT, 'Idle 2', x, y, { frame: 0 });
const crate = (x: number, y: number) =>
  thing(MERCHANT, 'Idle', x, y, { frame: 0 });
/** 0 barrel, 1 round barrel, 2 to 5 bottles */
const stuff = (frame: number, x: number, y: number) =>
  thing(SHIP, 'Other', x, y, { frame });
/** Chains from one height to another */
export function chain(x: number, from: number, to: number): Node2D[] {
  const { texture } = asset(SHIP).animations['Big'].frames[0];
  const parts: Node2D[] = [];
  const end = Math.round(to * TILE);
  for (let y = Math.round(from * TILE); y < end; y += 48) {
    parts.push(
      new Sprite(
        crop(texture, 40, 18, 16, Math.min(48, end - y)),
        new Vector(Math.round(x * TILE) - 8, y)
      )
    );
  }
  return parts;
}
/** A thick post, made of the thin one */
export function mast(x: number, from: number, to: number): Node2D {
  const texture = asset(ISLAND).tilemaps['Objects'].get(10)!;
  const columns = [5, 6, 6, 6, 6, 7, 7, 8];
  const height = Math.round((to - from) * TILE);
  const picture = createTexture(columns.length, height, context =>
    columns.forEach((column, i) => {
      for (let y = 0; y < height; y += TILE) {
        context.drawImage(texture.data, column, 0, 1, TILE, i, y, 1, TILE);
      }
    })
  );
  return new Sprite(picture, at(x, from).sub(new Vector(4, 0)));
}
const candle = (x: number, y: number) => [
  thing(SHIP, 'Candle Light', x, y - 21 / 32),
  thing(SHIP, 'Candle', x, y - 0.44),
];
const porthole = (x: number, y: number) => [
  thing(SHIP, 'Window', x, y),
  thing(SHIP, 'Window Light', x - 0.9, y + 0.53),
];
const treasure = (name: string, x: number, y: number) =>
  thing('Pirate Treasure', name, x, y, { speed: 0.4 });

function palm(isFront: boolean, x: number, ground: number, height: number) {
  const set = isFront ? 'Palm Trees Front' : 'Palm Trees Back';
  const [trunk, roots] = isFront
    ? [
        [9, 10],
        [12, 13],
      ]
    : [[7, 8], []];
  const left = Math.round(x * TILE);
  const line = (ids: number[], y: number) =>
    ids.map((id, i) => tile(set, id, left + i * TILE, y * TILE));
  const parts: Node2D[] = line(roots, ground);
  for (let y = ground - height; y < ground; y += 1)
    parts.push(...line(trunk, y));
  const crown = new AnimatedSprite(
    asset(`${ISLAND} Palm Tree`).animations[isFront ? 'P Front' : 'P Back'],
    new Vector(left, (ground - height) * TILE - (isFront ? 48 : 64))
  );
  crown.animationSpeed = 0.3;
  return [...parts, crown];
}

/** Water in front of things, from the surface down */
function water(from: number, to: number, surface: number) {
  const parts: Node2D[] = [];
  for (let x = from; x < to; x += 3) {
    const sprite = new AnimatedSprite(
      asset(MERCHANT).animations['Water'],
      new Vector(x * TILE, surface * TILE - 50)
    );
    sprite.animationSpeed = 0.3;
    parts.push(sprite);
  }
  return parts;
}

const ship = (x: number, waterline: number) => {
  const left = x * TILE;
  const top = waterline * TILE - 78;
  const create = (name: string, dx: number, dy: number) =>
    new AnimatedSprite(
      asset(MERCHANT).animations[name],
      new Vector(left + dx, top + dy)
    );
  return [create('Ship Idle', 0, 0), create('No Wind', 10, -21)];
};

/** A post from one height to another */
export function post(x: number, from: number, to: number) {
  const parts: Node2D[] = [];
  for (let y = to - 1; y > from - 1; y -= 1) {
    parts.push(tile('Objects', 10, x * TILE, Math.max(y, from) * TILE));
  }
  return parts;
}

/** Fills an area with one colour */
class Colour extends Node2D {
  constructor(private readonly color: string) {
    super(new Vector(-AROUND.left * TILE, AROUND.top * TILE));
  }
  override get width() {
    return (AROUND.left + AROUND.right) * TILE;
  }
  override get height() {
    return (AROUND.bottom - AROUND.top) * TILE;
  }
  override draw(context: AnyContext2D) {
    context.fillStyle = this.color;
    context.fillRect(this.position.x, this.position.y, this.width, this.height);
  }
}

/** A beam with metal at its ends */
export function beam(x: number, y: number, width: number): Node2D[] {
  const { tilemaps } = asset('Pirate Ship');
  const texture = (id: number) => tilemaps['Platforms'].get(id)!;
  const end = 8;
  const total = Math.round(width * TILE);
  const [left, top] = [Math.round(x * TILE), Math.round(y * TILE) - 1];
  const parts: Node2D[] = [];
  for (let at = end; at < total - end; at += TILE) {
    const size = Math.min(TILE, total - end - at);
    parts.push(
      new Sprite(crop(texture(61), 0, 0, size, 12), new Vector(left + at, top))
    );
  }
  parts.push(
    new Sprite(crop(texture(62), 0, 0, end, 12), new Vector(left, top)),
    new Sprite(
      crop(texture(62), TILE - end, 0, end, 12),
      new Vector(left + total - end, top)
    )
  );
  return parts;
}

/** The colour of the rock behind a cave, and stones in it */
const CAVE = '#453f52';

/** The small stones in a tile, without the dark rock around them */
function stonesOf(id: number): Texture {
  const { data } = asset(ISLAND).tilemaps['Terrain'].get(id)!;
  return createTexture(TILE, TILE, context => {
    context.drawImage(data, 0, 0);
    const image = context.getImageData(0, 0, TILE, TILE);
    const [r, g, b] = image.data.slice(0, 3);
    for (let i = 0; i < image.data.length; i += 4) {
      const [red, green, blue] = image.data.slice(i, i + 3);
      if (red === r && green === g && blue === b) image.data[i + 3] = 0;
    }
    context.putImageData(image, 0, 0);
  });
}

/** Rock with stones on top instead of grass: the ceiling, upside down */
function caveFloor(x: number, y: number, isSolid: Test): Sprite {
  const id = getFittingTile(x, -y, (a, b) => isSolid(a, -b));
  const { data } = asset(ISLAND).tilemaps['Terrain'].get(id)!;
  const picture = createTexture(TILE, TILE, context => {
    context.translate(0, TILE);
    context.scale(1, -1);
    context.drawImage(data, 0, 0);
  });
  return new Sprite(picture, at(x, y));
}

function createWalls(layout: Layout) {
  const stones = [5, 6].map(stonesOf);
  const { isOpen, isRoom, isPlanks, isGrassy, wall } = layout;
  const back: Node2D[] = [];
  const ground: Node2D[] = [];
  const isSolid = (x: number, y: number) => !isOpen(x, y);
  const isInside = (x: number, y: number) => isOpen(x, y) && !!isRoom?.(x, y);
  for (let y = AROUND.top; y < AROUND.bottom; y += 1) {
    for (let x = -AROUND.left; x < AROUND.right; x += 1) {
      const [left, top] = [x * TILE, y * TILE];
      if (isSolid(x, y)) {
        const id = getFittingTile(x, y, isSolid);
        ground.push(
          isPlanks?.(x, y)
            ? shipTile(id, 1, left, top)
            : wall === 'cave' && y > 11
              ? caveFloor(x, y, isSolid)
              : tile('Terrain', id, left, top)
        );
        const hasGrass =
          isGrassy &&
          isOpen(x, y - 1) &&
          !isInside(x, y - 1) &&
          (x * 7) % 5 < 3;
        if (hasGrass) {
          ground.push(tile('Grass', 1 + Math.abs(x % 2), left, top - TILE));
        }
      } else if (isInside(x, y)) {
        if (wall === 'ship') {
          back.push(shipTile(getFittingTile(x, y, isInside), 7, left, top));
        } else if ((x * 5 + y * 3) % 7 < 3) {
          const sprite = new Sprite(stones[(x + y) & 1], new Vector(left, top));
          sprite.opacity = 0.4;
          back.push(sprite);
        }
      }
    }
  }
  return { back, ground };
}

/** What makes each place different: behind the platforms, and in front */
function dressUp(id: string, isUpright: boolean): [Node2D[], Node2D[]] {
  const F = 16;
  switch (id) {
    case 'html-1':
      return [
        [
          ...palm(false, 22.4, F, 5),
          ...ship(-0.6, 16.9),
          ...[4.6, 8.4, 12.2].flatMap(x => post(x, F, 17.4)),
          ...water(-14, 15, 16.5),
        ],
        [
          crate(14.1, F),
          barrel(17.1, F),
          thing(`${ISLAND} Chest`, 'Open', 21.5, F, { frame: 0 }),
          ...palm(true, 23.9, F, 4),
          ...palm(true, -3, 14, 3),
        ],
      ];
    case 'html-2':
      return [
        [
          ...palm(false, 9.4, F, 4),
          ...palm(false, 10.2, F, 2),
          ...palm(false, 19.6, F, 6),
          ...palm(false, 0.6, F, 5),
        ],
        [
          ...palm(true, 1.6, F, 3),
          thing(`${ISLAND} Chest`, 'Close', 7.2, F, { frame: 0 }),
          thing(TRAPS, 'Idle 2', 10.4, F, { frame: 0 }),
          ...palm(true, 24.6, 10, 2),
        ],
      ];
    case 'html-3':
      return [
        [
          treasure('Blue Diamond', 3.5, 9.6),
          treasure('Green Diamond', 8.75, 8.4),
          treasure('Blue Diamond', 14.1, 12.4),
          treasure('Red Diamond', 13.9, 8.2),
          treasure('Blue Diamond', 3.5, 13.3),
          ...chain(4.5, 8, 11),
          ...[7.5, 10, 13].flatMap(x => chain(x, 7, 11)),
        ],
        [
          ...candle(3.4, F),
          ...candle(14.6, F),
          thing(TRAPS, 'Bite', 16.2, F, { frame: 0 }),
          stuff(1, 17.6, F),
          ...candle(21.5, F),
        ],
      ];
    case 'html-4':
      return [
        [
          thing(`${ISLAND} Flag`, 'Flag', 13.4, 11, { speed: 0.8 }),
          ...palm(false, -1, 11, 3),
        ],
        [
          ...palm(true, 1, 11, 4),
          thing(TRAPS, 'Idle', 17.7, 11, { frame: 0 }),
          barrel(16.4, 11),
          crate(19.6, 11),
          ...palm(true, 25.2, 11, 3),
        ],
      ];
    case 'html-5':
      return [
        [
          ...palm(false, 0.4, 14, 3),
          ...palm(false, 24.6, F, 4),
          ...(isUpright ? [] : [mast(8, 8.7, F)]),
        ],
        [
          thing(TRAPS, 'Head 2', 2.5, 10, { speed: 0.3 }),
          thing(TRAPS, 'Head 3', 13.5, 10, { speed: 0.3 }),
          ...(isUpright
            ? []
            : [thing(TRAPS, 'Head 1', 8, 8.8, { speed: 0.3 })]),
        ],
      ];
    case 'css-1':
      return [
        [
          ...ship(23.2, 14.6),
          ...palm(false, 2.4, F, 6),
          ...palm(false, 21, F, 6),
          ...water(11, 14, 16.4),
        ],
        [
          tile('Objects', 5, 12 * TILE, 12 * TILE),
          ...palm(true, 0.2, F, 3),
          ...palm(true, 23, F, 3),
        ],
      ];
    case 'css-2':
      return [
        [
          ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap(i =>
            post(0.6 + i * 3.35, 14.9, F)
          ),
          thing(`${ISLAND} Flag`, 'Flag', 21.6, 11.4, { speed: 0.8 }),
          ...post(21.33, 11.4, F),
          ...water(-14, 0, 17.6),
          ...water(25, 40, 17.6),
        ],
        [
          thing(`${ISLAND} Ship Helm`, 'Idle', 3.7, F, { frame: 0 }),
          barrel(11.2, F),
          crate(13.9, F),
          thing(TRAPS, 'Idle', 20.9, F, { frame: 0 }),
        ],
      ];
    case 'css-3':
      return [
        [
          ...porthole(9.4, 7.5),
          ...porthole(9.4, 12.6),
          ...candle(3.5, 8.6),
          ...candle(3.5, 13.6),
        ],
        [],
      ];
    case 'css-4':
      return [
        [
          ...porthole(19.4, 5.6),
          ...porthole(19.4, 11.6),
          ...candle(12.3, F),
          ...water(-14, 1, 17.4),
        ],
        [
          thing(TRAPS, 'Idle', 2.7, F, { frame: 0 }),
          thing(TRAPS, 'Idle', 7.4, F, { frame: 0 }),
          stuff(1, 9.9, F),
          stuff(0, 10.9, F),
          thing(TRAPS, 'Ball', 4.4, 16.28, { frame: 0 }),
          thing(TRAPS, 'Ball', 4.88, 16.28, { frame: 0 }),
          thing(TRAPS, 'Ball', 4.64, 15.87, { frame: 0 }),
        ],
      ];
    default:
      return [
        [
          ...[3.6, 8.4, 20.6, 25.4].flatMap(x => chain(x, 4, 8)),
          treasure('Golden Skull', 14.5, 13),
        ],
        [
          thing(`${ISLAND} Chest`, 'Close', 7, F, { frame: 0 }),
          thing(MERCHANT, 'Idle 3', 9.6, F, { frame: 0 }),
          treasure('Red Potion', 11.6, F),
          treasure('Green Bottle', 17.4, F),
          thing(`${ISLAND} Chest`, 'Close', 19.6, F, { frame: 0 }),
          thing(MERCHANT, 'Idle 3', 22.3, F, { frame: 0 }),
          ...candle(10.6, 13.4),
          ...candle(18.4, 13.4),
        ],
      ];
  }
}

/** Everything that stands still becomes one picture, the rest comes on top */
function flatten(parts: Node2D[]): Node2D[] {
  const [left, top] = [-AROUND.left * TILE, AROUND.top * TILE];
  const isStill = (part: Node2D): part is Sprite =>
    part instanceof Sprite && !(part instanceof AnimatedSprite);
  const picture = createTexture(
    (AROUND.left + AROUND.right) * TILE,
    (AROUND.bottom - AROUND.top) * TILE,
    context =>
      parts.filter(isStill).forEach(part => {
        if (!part.texture?.width) return;
        context.globalAlpha = part.opacity;
        const { x, y } = part.ownPosition;
        context.drawImage(part.texture.data, x - left, y - top);
      })
  );
  return [
    new Sprite(picture, new Vector(left, top)),
    ...parts.filter(part => !isStill(part)),
  ];
}

export function createScenery(layout: Layout, isUpright: boolean) {
  const { back, ground } = createWalls(layout);
  const [behind, inFront] = dressUp(layout.id, isUpright);
  const area = {
    x: -AROUND.left * TILE,
    y: AROUND.top * TILE,
    width: (AROUND.left + AROUND.right) * TILE,
    height: (21 - AROUND.top) * TILE,
  };
  const hasSky = !layout.isRoom || layout.id === 'css-4';
  return new Node2D(undefined, [
    hasSky ? new Sky(area, false) : new Colour(CAVE),
    ...(layout.light ? [new Colour(layout.light)] : []),
    ...flatten([...back, ...behind]),
    ...flatten([...ground, ...inFront]),
  ]);
}
