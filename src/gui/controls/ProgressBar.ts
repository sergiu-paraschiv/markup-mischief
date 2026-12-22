import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import {
  BAR_COLORS,
  createBar,
  type BarColor,
  type BarIcon,
} from '../art/bars';
import { createTexture, enlarge } from '../art/sheets';
import { getControlScale } from '../scale';

export interface ProgressBarOptions {
  /** What screen readers say */
  label: string;
  value?: number;
  max?: number;
  /** In pixels of the art, with the icon */
  length?: number;
  /** The sign at the start. Without one the bar is small. */
  icon?: BarIcon;
  /** Round ends. Only for bars without an icon. */
  isRound?: boolean;
  color?: BarColor;
}

/** Shows how much there is of something. The player cannot change it. */
export default class ProgressBar extends Node2D {
  private readonly frame: Sprite;
  private readonly fill: Sprite;
  private readonly max: number;
  private currentValue = 0;

  constructor(position: Vector, options: ProgressBarOptions) {
    super(position);
    const { label, value = 0, max = 100, length = 64 } = options;
    const { icon, isRound = false, color = 'red' } = options;
    this.max = max;

    const scale = getControlScale();
    const { frame, fill } = createBar(length, icon, isRound);
    this.frame = new Sprite(enlarge(frame, scale));
    this.fill = new Sprite(
      createTexture(fill.width * scale, fill.height * scale, context => {
        context.fillStyle = BAR_COLORS[color];
        context.fillRect(0, 0, fill.width * scale, fill.height * scale);
      }),
      new Vector(fill.x, fill.y).mul(scale)
    );
    this.addChild(this.frame);
    this.addChild(this.fill);

    const element = document.createElement('div');
    element.setAttribute('role', 'progressbar');
    element.setAttribute('aria-label', label);
    element.setAttribute('aria-valuemin', '0');
    element.setAttribute('aria-valuemax', `${max}`);
    element.style.width = `${this.width}px`;
    element.style.height = `${this.height}px`;
    element.style.pointerEvents = 'none';
    this.attachedDOM = element;
    this.value = value;
  }

  public get value(): number {
    return this.currentValue;
  }

  public set value(value: number) {
    this.currentValue = Math.min(this.max, Math.max(0, value));
    this.attachedDOM?.setAttribute('aria-valuenow', `${this.currentValue}`);

    const { fill, currentValue, max } = this;
    const scale = getControlScale();
    // Only full when it is full, and only empty when it is empty
    const steps = fill.width / scale;
    const step = Math.min(
      currentValue < max ? steps - 1 : steps,
      Math.max(
        currentValue > 0 ? 1 : 0,
        Math.round((currentValue / max) * steps)
      )
    );
    fill.isVisible = step > 0;
    fill.clipRegion = {
      x: 0,
      y: 0,
      width: step * scale,
      height: fill.height,
    };
  }

  override get width(): number {
    return this.frame.width;
  }

  override get height(): number {
    return this.frame.height;
  }
}
