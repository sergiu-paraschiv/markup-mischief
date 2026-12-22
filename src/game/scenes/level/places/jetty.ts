import { Vector, type Scene } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import { StaticBody } from '@engine/physics';
import { Platform } from '@game/entities';
import { createTexture } from '@gui';
import {
  animation,
  getAsset,
  ISLAND,
  MERCHANT,
  palm,
  piece,
  tile,
  TILE,
} from '../../menu/island/pieces';
import Sky from '../../menu/island/Sky';
import { getFittingTile, type TileTest } from '../../menu/island/terrain';
import type { PlatformConfig } from '../LevelData';
import type { Arrangement, LevelPlace } from './LevelPlace';

/** Everything here is in tiles, unless it says otherwise */
const JETTY = { left: 4, right: 15, y: 16 };
const SEA_BED = 17;
/** How far the scenery goes on, for screens of all shapes */
const SCENERY = { left: -20, right: 44, top: -24, bottom: 21 };

/** Like stairs. The first one is the lowest. */
const PLATFORMS: PlatformConfig = {
  platforms: [
    { x: 5, y: 15, width: 8 },
    { x: 6, y: 14, width: 8 },
    { x: 7, y: 13, width: 8 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 7,
    yMin: 0,
    yMax: 2,
    sectionWidth: TILE,
    verticalSpacing: TILE,
  },
  playerStartGrid: { x: 3, y: 0 },
};

const PAGE = new Vector(160, 100);
/** With its frame, in pixels */
const BOARD_WIDTH = PAGE.width + 8;

const isAir: TileTest = (x, y) =>
  x < 3 ? y < 14 : x < JETTY.right ? y < SEA_BED : y < JETTY.y;
const isRock: TileTest = (x, y) => !isAir(x, y);

/** One picture of everything that stands still, as big as it has to be */
function merge(sprites: Sprite[]): Sprite {
  const places = sprites.map(sprite => sprite.ownPosition);
  const left = Math.min(...places.map(({ x }) => x));
  const top = Math.min(...places.map(({ y }) => y));
  const right = Math.max(...sprites.map((s, i) => places[i].x + s.width));
  const bottom = Math.max(...sprites.map((s, i) => places[i].y + s.height));
  const picture = createTexture(right - left, bottom - top, context =>
    sprites.forEach(({ texture }, i) =>
      context.drawImage(texture.data, places[i].x - left, places[i].y - top)
    )
  );
  return new Sprite(picture, new Vector(left, top));
}

/** What moves is drawn over what stands still */
function layer(parts: Node2D[]): Node2D[] {
  const isMoving = (part: Node2D) => part instanceof AnimatedSprite;
  const still = parts.filter(
    (part): part is Sprite => part instanceof Sprite && !isMoving(part)
  );
  return [merge(still), ...parts.filter(isMoving)];
}

function post(x: number, from: number, to: number): Sprite[] {
  const parts: Sprite[] = [];
  for (let y = from; y < to; y += 1) {
    parts.push(tile(ISLAND, 'Objects', 10, Math.round(x * TILE), y * TILE));
  }
  return parts;
}

function createGround(): Node2D[] {
  const ground: Node2D[] = [];
  for (let y = 13; y < SCENERY.bottom; y += 1) {
    for (let x = SCENERY.left; x < SCENERY.right; x += 1) {
      if (isAir(x, y)) continue;
      const [left, top] = [x * TILE, y * TILE];
      const id = getFittingTile(x, y, isRock);
      ground.push(tile(ISLAND, 'Terrain', id, left, top));
      if (isAir(x, y - 1) && Math.abs(x * 7) % 5 < 3) {
        const grass = 1 + Math.abs(x % 2);
        ground.push(tile(ISLAND, 'Grass', grass, left, top - TILE));
      }
    }
  }
  return ground;
}

function createWater(): Node2D[] {
  const water: Node2D[] = [];
  // Each picture is three tiles wide, and its surface is 50 pixels down
  for (let x = 1; x <= JETTY.right; x += 3) {
    const top = 16.5 * TILE - 50;
    water.push(animation(MERCHANT, 'Water', x * TILE, top, 0.3));
  }
  return water;
}

/** Two posts, from behind the board to somewhere in the ground */
function createHolder(): Node2D {
  const posts = merge([
    ...post(0.5, 1, 11),
    ...post(BOARD_WIDTH / TILE - 1.1, 1, 11),
  ]);
  return new Node2D(undefined, [posts]);
}

function createScenery(holder: Node2D): Node2D {
  const ground = JETTY.y * TILE;
  const sky = new Sky(
    {
      x: SCENERY.left * TILE,
      y: SCENERY.top * TILE,
      width: (SCENERY.right - SCENERY.left) * TILE,
      height: (SEA_BED + 1 - SCENERY.top) * TILE,
    },
    true
  );
  const [closed] = getAsset(`${ISLAND} Chest`).animations['Open'].frames;
  const chest = new Sprite(
    closed.texture,
    new Vector(22 * TILE - 32, ground - 51)
  );
  return new Node2D(undefined, [
    sky,
    ...layer([
      ...palm('back', 22.4, ground, 5, 0.25),
      ...[4.6, 8.4, 12.2].flatMap(x => post(x, JETTY.y, SEA_BED + 1)),
    ]),
    holder,
    ...createWater(),
    ...layer([
      ...createGround(),
      chest,
      piece('crate', 14.1 * TILE, ground),
      piece('strongBarrel', 17.1 * TILE, ground),
      ...palm('front', 23.9, ground, 4, 0.4),
      ...palm('front', -3, 14 * TILE, 3, 0.35),
    ]),
  ]);
}

/** Nobody leaves the jetty, and nothing falls into the water */
function createEdges(): StaticBody[] {
  const height = JETTY.y - SCENERY.top;
  return [JETTY.left - 1, JETTY.right].map(x => {
    const edge = new StaticBody(new Vector(x * TILE, SCENERY.top * TILE));
    edge.setColliderDimensions(new Vector(TILE, height * TILE));
    return edge;
  });
}

const scaled = (x: number, y: number) =>
  new Vector(Math.round(x * TILE), Math.round(y * TILE));
const area = (x: number, y: number, width: number, height: number) => {
  const [start, size] = [scaled(x, y), scaled(width, height)];
  return { x: start.x, y: start.y, width: size.width, height: size.height };
};
const spot = (x: number, y: number, anchor: [number, number]) => {
  const at = scaled(x, y);
  return { x: at.x, y: at.y, anchor };
};

const WIDE_FOCUS = area(3.2, 7.9, 17.6, 10.1);
const WIDE: Omit<Arrangement, 'controlScale' | 'menuScale'> = {
  focus: WIDE_FOCUS,
  board: scaled(15.1, 8.4),
  tabs: spot(17.73, 11.95, [0.5, 0]),
  menuButton: spot(20.3, 15.5, [1, 1]),
  levelName: spot(20.6, 17.8, [1, 1]),
  trail: { ...spot(3.6, 17.62, [0, 0.5]), width: 11 * TILE },
  menuArea: WIDE_FOCUS,
};
const UPRIGHT_FOCUS = area(3.7, 6.2, 11.7, 13);

/** The first levels are short, so this place is small and everything is big */
export function createJetty(): LevelPlace {
  const holder = createHolder();
  return {
    html: PLATFORMS,
    page: PAGE,
    holder,
    build: (scene: Scene) => {
      scene.addChild(createScenery(holder));
      createEdges().forEach(edge => scene.addChild(edge));
      const { left, right, y } = JETTY;
      scene.addChild(
        new Platform(scaled(left, y), new Vector((right - left) * TILE, 1))
      );
    },
    arrangements: {
      computer: { ...WIDE, controlScale: 1.25, menuScale: 1.25 },
      sideways: {
        ...WIDE,
        // They are wider than the board here
        tabs: spot(20.75, 11.95, [1, 0]),
        controlScale: 1.7,
        menuScale: 1.5,
      },
      upright: {
        focus: UPRIGHT_FOCUS,
        // Above the platforms
        board: scaled(6.6, 7),
        tabs: spot(4, 18, [0, 0]),
        menuButton: spot(15.2, 17.7, [1, 0]),
        levelName: spot(15.2, 7, [1, 1]),
        trail: { ...spot(4, 17.6, [0, 0.5]), width: 7 * TILE },
        controlScale: 1.5,
        menuScale: 1.5,
        menuArea: UPRIGHT_FOCUS,
      },
    },
  };
}
