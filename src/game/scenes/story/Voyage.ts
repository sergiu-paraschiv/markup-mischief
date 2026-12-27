import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { TickEvent } from '@engine/renderer';
import { createGlitter, createGulls } from '../level/places/life';
import {
  createGround,
  createMast,
  createSky,
  layer,
  post,
  SCENERY,
} from '../level/places/parts';
import {
  animation,
  ISLAND,
  MERCHANT,
  palm,
  piece,
  tile,
  TILE,
} from '../menu/island/pieces';
import type { TileTest } from '../menu/island/terrain';
import type { Story } from './storyLines';

/** Everything here is in tiles, unless it says otherwise */
export const DECK = 14;
/** The middle of what happens */
export const MIDDLE = 11;
const SHIP = { left: 0, right: 22 };
const COAST = 13;
const SEA_BED = 17;

const SAIL_MS = 5200;
/** From home to the sandbanks */
const DISTANCE = 27;
const PLACES: Record<Story['place'], number> = {
  home: 0,
  sandbanks: DISTANCE,
  sea: 3 * DISTANCE,
};

const isShip: TileTest = x => x >= SHIP.left && x <= SHIP.right;
const isAboveShip: TileTest = (x, y) => {
  if (!isShip(x, y)) return true;
  return y < (x === SHIP.left || x === SHIP.right ? DECK - 2 : DECK);
};

const createCoast = (isLand: (x: number) => boolean) =>
  createGround((x, y) => !isLand(x) || y < COAST || y > SEA_BED);

/** Where the last HTML level was */
function createHome(): Node2D {
  const ground = COAST * TILE;
  return new Node2D(
    undefined,
    layer([
      ...palm('back', 15, ground, 3, 0.3),
      ...palm('back', 18.6, ground, 5, 0.25),
      ...createCoast(x => x >= 14 && x <= 24),
    ])
  );
}

/** Two banks with the rock between them, like in the first CSS levels */
function createSandbanks(): Node2D {
  const ground = COAST * TILE;
  return new Node2D(
    new Vector(DISTANCE * TILE, 0),
    layer([
      ...palm('back', 4.4, ground, 4, 0.3),
      ...palm('back', 16.4, ground, 3, 0.25),
      ...createCoast(x => (x >= 1 && x <= 8) || (x >= 13 && x <= 21)),
      tile(ISLAND, 'Objects', 5, 14 * TILE, ground - TILE),
    ])
  );
}

function createShip(): Node2D[] {
  const deck = DECK * TILE;
  // Each picture of the waves is 3 wide, its surface is 50 pixels down
  const top = Math.round(15.4 * TILE) - 50;
  return [
    createMast(4.6, SCENERY.top, DECK),
    ...layer([
      ...post(17.33, 9.375, DECK),
      animation(
        `${ISLAND} Flag`,
        'Flag',
        Math.round(17.6 * TILE) - 24,
        Math.round(9.4 * TILE) - 109,
        0.8
      ),
      ...[-12, -9, -6, -3, 23, 26, 29, 32].map(x =>
        animation(MERCHANT, 'Water', x * TILE, top, 0.3)
      ),
      ...createGround(isAboveShip, isShip),
      piece('strongBarrel', Math.round(5.7 * TILE), deck),
      piece('crate', Math.round(15.8 * TILE), deck),
      piece('cannon', Math.round(19 * TILE), deck),
    ]),
  ];
}

/**
 * On the deck of the ship, between home and the sandbanks. The ship stays where
 * it is, and the land goes by.
 */
export default class Voyage extends Node2D {
  private readonly land = new Node2D(undefined, [
    createHome(),
    createSandbanks(),
  ]);
  private start: number | undefined;
  private onArrival: (() => void) | undefined;

  constructor(place: Story['place'], isMoving: boolean) {
    super();
    this.moveTo(PLACES[place]);
    [
      createSky(SCENERY.bottom),
      ...(isMoving ? [...createGlitter(9), createGulls(5.6)] : []),
      this.land,
      ...createShip(),
    ].forEach(part => this.addChild(part));
    this.on(TickEvent, ({ currentTime }) => this.update(currentTime));
  }

  private moveTo(tiles: number): void {
    this.land.position = new Vector(-Math.round(tiles * TILE), 0);
  }

  /** Slowly away from home, and slowly to the sandbanks */
  public sail(onArrival: () => void): void {
    this.onArrival = onArrival;
  }

  private update(now: number): void {
    if (!this.onArrival) return;
    this.start ??= now;
    const t = Math.min((now - this.start) / SAIL_MS, 1);
    const done = t * t * (3 - 2 * t);
    this.moveTo(done * DISTANCE);
    if (t === 1) {
      const { onArrival } = this;
      this.onArrival = undefined;
      onArrival();
    }
  }
}
