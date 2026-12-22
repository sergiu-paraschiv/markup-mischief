import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import { Texture, type AssetsMap } from '@engine/loaders';
import { createCanvas } from '@engine/utils';
import type { GameMode } from '@game/progression';
import { isUprightPhone } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import { getTreasure, LEVELS_PER_TREASURE } from '@game/treasure';
import { Button, closeEdge, Group, Text, type SpriteButton } from '@gui';

export interface LevelMapOptions {
  mode: GameMode;
  levels: number;
  /** The first level that is not finished yet */
  next: number;
  /** Then no level can be chosen */
  isClosed?: boolean;
  /** Without treasure and coin */
  isPlain?: boolean;
  onPlay: (level: number) => void;
}

const COLUMNS = 10;
const COLUMNS_UPRIGHT = 5;
/** Free space between the buttons */
const SPACE = new Vector(6, 7);
/** The first treasure stands out at the top */
const TOP = 3;

const DONE_COLOR = '#5b2832';
const LATER_COLOR = 'rgba(91, 40, 50, 0.3)';
const SHADOW_COLOR = 'rgba(91, 40, 50, 0.55)';

/**
 * How far the levels are apart. A bigger map would be shown smaller on phones,
 * where this is just enough for a finger.
 */
const CELL = new Vector(30, 28);
const CELL_UPRIGHT = new Vector(26, 24);

/** A dashed line from button to button, like the one on the paper */
function drawPath(
  area: Vector,
  places: Vector[],
  size: Vector,
  next: number
): Texture {
  const { canvas, context } = createCanvas(area.width, area.height);
  const middle = new Vector(Math.floor(size.x / 2), Math.floor(size.y / 2));
  const points = places.map(place => place.add(middle));
  points.slice(1).forEach((end, i) => {
    const start = points[i];
    const way = end.sub(start);
    const length = Math.abs(way.x) + Math.abs(way.y);
    const isLevel = way.y === 0;
    // Level i + 1 is at the start, and the path to the next one is done
    context.fillStyle = i + 1 < next ? DONE_COLOR : LATER_COLOR;
    for (let at = 0; at < length; at += 6) {
      const { x, y } = start.add(way.mul(at / length));
      const [width, height] = isLevel ? [4, 2] : [2, 4];
      context.fillRect(Math.round(x) - 1, Math.round(y) - 1, width, height);
    }
  });
  // It would shine through the faded buttons and cross out their numbers
  places.forEach(({ x, y }) => context.clearRect(x, y, size.x, size.y));
  return Texture.fromImage(canvas);
}

/**
 * Everything on the map that cannot be used, as one picture: drawing all the
 * numbers in every frame would be slow. Words in the crisp font belong to the
 * page, so there it has to be drawn piece by piece.
 */
class Scenery extends Group {
  constructor(
    size: Vector,
    private readonly name: string
  ) {
    super(new Vector(), size);
    this.cacheable = true;
  }

  override get cacheKey(): string | undefined {
    return DeviceSettings.getInstance().font === 'pixel'
      ? `level-map:${this.name}:${this.width}x${this.height}`
      : undefined;
  }
}

/** All levels of a mode on one page, with the way through them */
export default class LevelMap extends Node2D {
  /** The button of the next level, if it can be chosen */
  public readonly nextButton: SpriteButton | undefined;
  private readonly area: Vector;

  constructor({
    mode,
    levels,
    next,
    isClosed = false,
    isPlain = false,
    onPlay,
  }: LevelMapOptions) {
    super();
    const isUpright = isUprightPhone();
    const columns = isUpright ? COLUMNS_UPRIGHT : COLUMNS;
    const cell = isUpright ? CELL_UPRIGHT : CELL;
    const size = cell.sub(SPACE);
    const rows = Math.ceil(levels / columns);
    this.area = new Vector(columns * cell.x, TOP + rows * cell.y).sub(SPACE);

    const numbers = Array.from({ length: levels }, (_, i) => i + 1);
    const places = numbers.map(level => {
      const row = Math.floor((level - 1) / columns);
      const step = (level - 1) % columns;
      // Every second row goes back, so that the way never jumps
      const column = row % 2 === 0 ? step : columns - 1 - step;
      return new Vector(column * cell.x, TOP + row * cell.y);
    });

    const scenery = new Scenery(this.area, `${next}:${levels}:${isClosed}`);
    scenery.addChild(new Sprite(drawPath(this.area, places, size, next)));
    this.addChild(scenery);

    for (const level of numbers) {
      const isDone = level < next;
      const isLocked = isClosed || level > next;
      const number = new Text(`${level}`);
      number.crispOverhang = 3;
      const button = new Button(
        places[level - 1],
        number,
        isDone ? 'primary' : 'secondary',
        {
          size,
          isLocked,
          label: `Level ${level}, ${isLocked ? 'locked' : isDone ? 'finished' : 'next'}`,
        }
      );
      button.action = () => onPlay(level);
      (isLocked ? scenery : this).addChild(button);
      if (level === next && !isLocked) {
        this.nextButton = button;
      }
    }

    if (isPlain) return;

    // On the upper right corners of their levels
    const corner = new Vector(size.x - 2, -4);
    for (
      let level = LEVELS_PER_TREASURE;
      level <= levels;
      level += LEVELS_PER_TREASURE
    ) {
      const { picture } = getTreasure(mode, level);
      const center = places[level - 1].add(corner);
      const treasure = new Sprite(
        picture,
        new Vector(
          Math.round(center.x - picture.width / 2),
          Math.round(center.y - picture.height / 2)
        )
      );
      if (level >= next) {
        treasure.fillColor = SHADOW_COLOR;
      }
      this.addChild(treasure, 1);
    }
    if (this.nextButton && next % LEVELS_PER_TREASURE !== 0) {
      this.addChild(createCoin(places[next - 1].add(corner)), 1);
    }
  }

  override get width(): number {
    return this.area.width;
  }

  override get height(): number {
    return this.area.height;
  }
}

/** Turning, to show where it goes on */
function createCoin(center: Vector): AnimatedSprite {
  const animation =
    GlobalContext.get<AssetsMap>('assets')['Pirate Treasure'].animations[
      'Gold Coin'
    ];
  const { width, height } = animation.frames[0].texture;
  const frames = animation.frames.map(frame => ({
    ...frame,
    texture: closeEdge(frame.texture),
  }));
  return new AnimatedSprite(
    { ...animation, frames },
    center.sub(new Vector(width / 2, height / 2))
  );
}
