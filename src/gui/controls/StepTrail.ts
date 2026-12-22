import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import type { Texture } from '@engine/loaders';
import type { AnyContext2D } from '@engine/utils';
import { createTexture } from '../art/sheets';

const COLORS = {
  /** For paper and light wood */
  paper: {
    done: '#5a9c62',
    doneShade: '#33323d',
    later: '#b9826a',
    here: '#ffffff',
    shadow: 'rgba(91, 40, 50, 0.55)',
  },
  /** For the dark rock around levels */
  rock: {
    done: '#f7ec9b',
    doneShade: '#d8a657',
    later: '#8d879b',
    here: '#ffffff',
    shadow: 'rgba(251, 243, 224, 0.65)',
  },
};

export interface StepTrailOptions {
  /** What screen readers say, like "Levels to the Blue Diamond" */
  label: string;
  /** In pixels of the art */
  width: number;
  /** What is at the end. A shadow until all steps are done. */
  prize: Texture;
  /** How many steps are done */
  done?: number;
  /** The step that gets a white edge, from 1 */
  here?: number;
  /** With the one that has the prize */
  steps?: number;
  /** What it is drawn on */
  on?: keyof typeof COLORS;
}

const HEIGHT = 14;
const MIDDLE = HEIGHT / 2;
/** From the ends of the trail to the middle of the first mark and the prize */
const START = 6;
const END = 10;
const DASH = 3;
const DASH_DISTANCE = 6;

/**
 * Steps on the way to a prize, in the style of the line on a treasure map. It
 * is one picture, so it costs nothing to show. A prize can be up to 20 pixels
 * wide. A high one stands out at the top.
 */
export default class StepTrail extends Node2D {
  private readonly line = new Sprite();
  private readonly prize: Sprite;
  private readonly steps: number;
  private currentDone: number;
  private currentHere: number | undefined;

  constructor(
    position: Vector,
    private readonly options: StepTrailOptions
  ) {
    super(position);
    const { label, width, prize, done = 0, steps = 10 } = options;
    this.steps = steps;
    this.currentDone = done;
    this.currentHere = options.here;
    this.prize = new Sprite(
      prize,
      new Vector(
        Math.round(this.getX(steps) - prize.width / 2),
        Math.min(Math.floor(MIDDLE - prize.height / 2), HEIGHT - prize.height)
      )
    );
    this.addChild(this.line);
    this.addChild(this.prize);

    const element = document.createElement('div');
    element.setAttribute('role', 'progressbar');
    element.setAttribute('aria-label', label);
    element.setAttribute('aria-valuemin', '0');
    element.setAttribute('aria-valuemax', `${steps}`);
    element.style.width = `${width}px`;
    element.style.height = `${HEIGHT}px`;
    element.style.pointerEvents = 'none';
    this.attachedDOM = element;
    this.update();
  }

  public get done(): number {
    return this.currentDone;
  }

  public set done(done: number) {
    this.currentDone = done;
    this.update();
  }

  /** The step that gets a white edge, if there is one */
  public set here(here: number | undefined) {
    this.currentHere = here;
    this.update();
  }

  /** The middle of a step */
  private getX(step: number): number {
    const distance = (this.options.width - START - END) / (this.steps - 1);
    return Math.round(START + (step - 1) * distance);
  }

  private update(): void {
    const { on = 'paper', width } = this.options;
    this.line.texture = createTexture(width, HEIGHT, context =>
      this.drawLine(context)
    );
    this.prize.fillColor =
      this.done >= this.steps ? undefined : COLORS[on].shadow;
    this.attachedDOM?.setAttribute('aria-valuenow', `${this.done}`);
  }

  private drawLine(context: AnyContext2D): void {
    const { done, steps } = this;
    const { on = 'paper' } = this.options;
    const here = this.currentHere ?? 0;
    const colors = COLORS[on];
    const fill = (
      color: string,
      x: number,
      y: number,
      width: number,
      height: number
    ) => {
      context.fillStyle = color;
      context.fillRect(x, y, width, height);
    };
    /** Square, without the four corners */
    const mark = (color: string, x: number, size: number) => {
      const start = -size / 2;
      fill(color, x + start, MIDDLE + start + 1, size, size - 2);
      fill(color, x + start + 1, MIDDLE + start, size - 2, size);
    };

    for (let step = 1; step < steps; step += 1) {
      const x = this.getX(step);
      const isDone = step <= done;
      const isLast = step === steps - 1;
      const end = this.getX(step + 1) - (isLast ? END + 1 : START);
      for (let dash = x + START; dash < end; dash += DASH_DISTANCE) {
        const color = step < Math.max(done, here) ? colors.done : colors.later;
        fill(color, dash, MIDDLE - 1, Math.min(DASH, end - dash), 1);
      }

      if (step === here) {
        mark(colors.here, x, 12);
      }
      if (step === here || isDone) {
        mark(colors.doneShade, x, 8);
        fill(colors.done, x - 3, MIDDLE - 3, 6, 5);
      } else {
        mark(colors.later, x, 4);
      }
    }
  }

  override get width(): number {
    return this.options.width;
  }

  override get height(): number {
    return HEIGHT;
  }
}
