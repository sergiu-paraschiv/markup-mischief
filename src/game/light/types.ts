import type { Node2D } from '@engine/elements';
import type { Rect } from '@game/screen';

export interface Point {
  x: number;
  y: number;
}

interface AnyLight {
  /** What it falls on besides platforms, tags and characters */
  solid: Node2D[];
}

/** A sun over the sea. All of it is in pixels of the place. */
export interface SunLight extends AnyLight {
  kind: 'sun';
  /** Its middle */
  sun: Point;
  /** How low it is. In the evening it is red, and everything gets darker. */
  time?: 'day' | 'dusk';
  /** Where the sea ends */
  bottom: number;
  /** Water that is so near that one can see into it */
  pool?: Rect;
  /** Where it does not get to, because it is inside. Up to two rooms. */
  indoors?: readonly Rect[];
}

/** Its position is that of the flame */
export interface Lamp extends Point {
  /** Where nothing of its light is left */
  reach: number;
  /** Usually up to 1 */
  brightness: number;
}

/** A dark room with some lamps in it, also in pixels */
export interface LampLight extends AnyLight {
  kind: 'lamps';
  /** Where they are now: they can move */
  lamps: readonly Lamp[];
  /** Day falls in through them */
  portholes?: readonly Point[];
  /** Around it nothing gets dark */
  room: Rect;
  /** How dark it is without the lamps, from 0 to 1. By default 0.48. */
  darkness?: number;
  /** How much colour the lamps give, by default 0.15. Dark walls need more. */
  warmth?: number;
}

export type PlaceLight = SunLight | LampLight;
