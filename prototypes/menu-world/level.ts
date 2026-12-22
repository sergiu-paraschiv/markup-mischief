import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { Texture } from '@engine/loaders';
import { createCanvas } from '@engine/utils';
import { animations, button, MenuBoard, Words } from './boards';

const STEPS = 10;
const HEIGHT = 14;

const COLORS = {
  /** In the dark rock below the floor of a level */
  rock: {
    done: '#f7ec9b',
    doneShade: '#d8a657',
    later: '#8d879b',
    here: '#ffffff',
    shadow: 'rgba(251, 243, 224, 0.65)',
  },
  /** On the paper of a sign */
  paper: {
    done: '#5a9c62',
    doneShade: '#33323d',
    later: '#b9826a',
    here: '#ffffff',
    shadow: 'rgba(91, 40, 50, 0.55)',
  },
};

export interface TrailOptions {
  /** How many of the ten steps are finished */
  done: number;
  /** The step the player stands on, from 1. None after a win. */
  here?: number;
  /** A tag of `Pirate Treasure` */
  reward: string;
  width: number;
  on: keyof typeof COLORS;
}

/**
 * Ten steps to the next piece of treasure, in the style of the line on the
 * map. One picture that only changes when a level is won.
 */
export class StepTrail extends Node2D {
  constructor(private readonly options: TrailOptions) {
    super();
    this.show(options.done);
  }

  show(done: number, here = this.options.here): void {
    const { reward, width, on } = this.options;
    const colors = COLORS[on];
    const { canvas, context } = createCanvas(width, HEIGHT);
    const distance = (width - 16) / (STEPS - 1);
    const at = (step: number) => Math.round(6 + (step - 1) * distance);
    const middle = HEIGHT / 2;
    const fill = (
      color: string,
      x: number,
      y: number,
      w: number,
      h: number
    ) => {
      context.fillStyle = color;
      context.fillRect(x, y, w, h);
    };
    for (let step = 1; step < STEPS; step += 1) {
      const color =
        step < done || step < (here ?? 0) ? colors.done : colors.later;
      // The last piece stops before the treasure
      const end = at(step + 1) - (step === STEPS - 1 ? 11 : 6);
      for (let x = at(step) + 6; x < end; x += 6)
        fill(color, x, middle - 1, Math.min(3, end - x), 1);
    }
    /** A round mark, as wide as it is high */
    const mark = (color: string, x: number, size: number) => {
      const half = size / 2;
      fill(color, x - half, middle - half + 1, size, size - 2);
      fill(color, x - half + 1, middle - half, size - 2, size);
    };
    for (let step = 1; step < STEPS; step += 1) {
      const x = at(step);
      const isDone = step <= done;
      if (step === here) mark(colors.here, x, 12);
      if (step === here || isDone) {
        mark(colors.doneShade, x, 8);
        fill(colors.done, x - 3, middle - 3, 6, 5);
      } else {
        mark(colors.later, x, 4);
      }
    }
    this.removeAllChildren();
    this.addChild(new Sprite(Texture.fromImage(canvas)));
    const treasure = createTreasure(reward, done === STEPS, on);
    treasure.position = new Vector(at(STEPS) - 32, middle - 32);
    this.addChild(treasure);
  }

  override get width() {
    return this.options.width;
  }
  override get height() {
    return HEIGHT;
  }
}

function createTreasure(
  name: string,
  isFound: boolean,
  on: keyof typeof COLORS
): Sprite {
  const [{ texture }] = animations('Pirate Treasure')[name].frames;
  const sprite = new Sprite(texture);
  if (!isFound) sprite.fillColor = COLORS[on].shadow;
  return sprite;
}

/** What screen readers and players call the treasure */
const NAMES: Record<string, string> = {
  'Small Map 1': 'Piece of a Map',
  Idle: 'Big Map',
};

export interface WinOptions {
  /** Like "HTML 23" */
  name: string;
  level: number;
  levels: number;
  reward: string;
  isReplay: boolean;
  isPlain: boolean;
  next: () => void;
  toMap: () => void;
}

/** After a win: one step more on the trail, and Enter goes on */
export class WinSign extends MenuBoard {
  constructor(options: WinOptions) {
    const { level, levels, reward, isReplay, isPlain } = options;
    const step = ((level - 1) % STEPS) + 1;
    const left = STEPS - step;
    const isFound = left === 0 && !isReplay;
    const treasure = NAMES[reward] ?? reward;
    const words = (text: string) => [new Words(text, 170)];

    const next = button('Next level', options.next);
    const map = button('Map', options.toMap, 'secondary');
    const mapFirst = button('Show the map', options.toMap);
    const isLast = level === levels;

    const trail = new StepTrail({
      done: step - 1,
      reward,
      width: 170,
      on: 'paper',
    });
    if (!isReplay && !isPlain) setTimeout(() => trail.show(step), 350);

    const rows = isReplay
      ? [
          words('You had finished this one before.'),
          [
            button('Map', options.toMap),
            button('Next level', options.next, 'secondary'),
          ],
        ]
      : isPlain
        ? [words(`${level} of ${levels}`), isLast ? [mapFirst] : [next, map]]
        : [
            [trail],
            words(
              isFound
                ? `You found the ${treasure}!`
                : left === 1
                  ? `1 more level to the ${treasure}`
                  : `${left} more levels to the ${treasure}`
            ),
            isFound ? [mapFirst] : [next, map],
          ];
    super({
      title: `${options.name} done`,
      rows,
      maxWidth: 200,
      autofocus: rows[rows.length - 1][0] as typeof next,
    });
  }
}
