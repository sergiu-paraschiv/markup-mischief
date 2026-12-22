import { Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { shade } from '../art/sheets';
import { createOutline } from '../art/silhouette';
import { getSliderArt } from '../art/slider';
import Group from '../layout/Group';
import Layout3Slice from '../layout/Layout3Slice';
import { getControlScale } from '../scale';
import { PRESSED_SHADE } from './Button';
import InputControl, { type InputControlOptions } from './InputControl';
import { OUTLINE_FOCUSED } from './SpriteButton';

export interface SliderOptions extends InputControlOptions {
  min?: number;
  max?: number;
  step?: number;
  value?: number;
  /** How long the track is, in pixels of the art. Twice that on phones. */
  length?: number;
  /** Upright, with the highest value on top */
  isVertical?: boolean;
  /** Is called all the time while the handle moves */
  onChange?: (value: number) => void;
}

const OUTLINE_HOVER = 'rgba(255, 255, 255, 0.5)';

/** Browsers move the handle by its own width, so theirs must be like ours */
function addHandleStyles() {
  const id = 'gui-slider-handle';
  if (document.getElementById(id)) {
    return;
  }
  const handle =
    '{ -webkit-appearance: none; appearance: none; border: 0; border-radius: 0; width: var(--handle); height: 100%; }';
  const style = document.createElement('style');
  style.id = id;
  // One rule each: a browser drops a whole rule with a name it does not know
  style.textContent = `
    .gui-slider::-webkit-slider-runnable-track { height: 100%; }
    .gui-slider::-webkit-slider-thumb ${handle}
    .gui-slider::-moz-range-thumb ${handle}`;
  document.head.appendChild(style);
}

export default class Slider extends InputControl {
  private readonly picture: Group;
  private readonly outline: Sprite;
  private readonly handle: Sprite;
  private readonly isVertical: boolean;

  constructor(position: Vector, options: SliderOptions) {
    super(position, 'range', options);
    const { min = 0, max = 100, step = 1, value = min, length = 80 } = options;
    const scale = getControlScale();
    this.isVertical = options.isVertical ?? false;

    const { input } = this;
    input.min = `${min}`;
    input.max = `${max}`;
    input.step = `${step}`;
    input.value = `${value}`;
    input.addEventListener('input', () => {
      this.updateLook();
      options.onChange?.(this.value);
    });

    const art = getSliderArt(this.isVertical, scale);
    this.handle = new Sprite(art.handle);
    this.outline = createOutline(
      this.handle,
      this.handle.width,
      this.handle.height
    );

    const along = Math.round(length * scale);
    const size = this.isVertical
      ? new Vector(this.handle.width, along)
      : new Vector(along, this.handle.height);
    const track = this.isVertical
      ? this.createUprightTrack(along)
      : new Layout3Slice(along, art.start, art.middle, art.end);
    track.position = this.isVertical
      ? new Vector(2 * scale, 0)
      : new Vector(0, 3 * scale);

    this.picture = new Group(new Vector(), size, [
      track,
      this.outline,
      this.handle,
    ]);
    this.addChild(this.picture);
    this.coverWithInput(size);
    this.setUpInput();
  }

  private createUprightTrack(length: number): Group {
    const { start, middle, end } = getSliderArt(true, getControlScale());
    const track = new Group(new Vector(), new Vector(start.width, length));
    const last = length - end.height;
    for (let y = start.height; y < last; y += middle.height) {
      const part = new Sprite(middle, new Vector(0, y));
      if (y + middle.height > last) {
        part.clipRegion = {
          x: 0,
          y: 0,
          width: middle.width,
          height: last - y,
        };
      }
      track.addChild(part);
    }
    track.addChild(new Sprite(start));
    track.addChild(new Sprite(end, new Vector(0, last)));
    return track;
  }

  private setUpInput(): void {
    const { input, isVertical, handle } = this;
    addHandleStyles();
    input.className = 'gui-slider';
    input.style.setProperty(
      '--handle',
      `${isVertical ? handle.height : handle.width}px`
    );
    // Dragging must not scroll the page
    input.style.touchAction = 'none';

    // What a finger can hit goes past the ends of the track, the values do not
    const grow = isVertical
      ? -this.attachedDOMOffset.y
      : -this.attachedDOMOffset.x;
    if (!isVertical) {
      input.style.padding = `0 ${grow}px`;
      return;
    }

    // Not every browser has upright inputs, so this is a normal one, turned
    const { width, height } = input.style;
    const frame = document.createElement('div');
    frame.setAttribute('data-interactive', 'true');
    frame.style.width = width;
    frame.style.height = height;
    Object.assign(input.style, {
      width: height,
      height: width,
      padding: `0 ${grow}px`,
      top: height,
      transform: 'rotate(-90deg)',
      webkitTransform: 'rotate(-90deg)',
      transformOrigin: 'left top',
    });
    input.setAttribute('aria-orientation', 'vertical');
    frame.appendChild(input);
    this.attachedDOM = frame;
  }

  protected updateLook(): void {
    const { handle, outline, isVertical, picture, input } = this;
    const min = Number(input.min);
    const range = Number(input.max) - min;
    const part = range > 0 ? (this.value - min) / range : 0;
    handle.position = isVertical
      ? new Vector(0, Math.round((picture.height - handle.height) * (1 - part)))
      : new Vector(Math.round((picture.width - handle.width) * part), 0);

    outline.position = handle.ownPosition.sub(new Vector(1, 1));
    outline.fillColor = !this.isActive
      ? 'transparent'
      : this.isFocused
        ? OUTLINE_FOCUSED
        : OUTLINE_HOVER;
    const { handle: normal } = getSliderArt(isVertical, getControlScale());
    handle.texture = this.isPressed ? shade(normal, PRESSED_SHADE) : normal;
    picture.opacity = this.isDisabled ? 0.5 : 1;
  }

  public get value(): number {
    return Number(this.input.value);
  }

  /** Does not call `onChange`, which is only for what the player does */
  public set value(value: number) {
    this.input.value = `${value}`;
    this.updateLook();
  }

  override get width(): number {
    return this.picture.width;
  }

  override get height(): number {
    return this.picture.height;
  }
}
