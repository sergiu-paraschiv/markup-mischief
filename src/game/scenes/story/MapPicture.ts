import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { TickEvent } from '@engine/renderer';
import { getMapPictures, getPiecePlace, MAP_SIZE } from '@game/treasure';

const FLY_MS = 900;
/** From one piece to the next */
const FLY_DELAY = 180;
/** Before they become one */
const PAUSE_MS = 250;
const OPENING_FRAME_MS = 110;
const COLOR_DELAY = 500;
const COLOR_MS = 1200;
const BLINK_MS = 180;
const BLINKS = 7;

/** Where the pieces come from, from the middle of the map and in its pixels */
const STARTS = [
  [-75, -30],
  [75, -45],
  [-85, 30],
  [85, 20],
];

/** The map, big enough to look at. It starts with nothing. */
export default class MapPicture extends Node2D {
  private readonly pictures = getMapPictures();
  private readonly pieces: Sprite[];
  private readonly opening = new Sprite();
  private readonly open = new Node2D();
  private readonly colors: Sprite[];
  /** What happens now, with the time since its start */
  private show: ((time: number) => boolean) | undefined;
  private start: number | undefined;
  private onEnd: (() => void) | undefined;

  constructor(colors: number) {
    super();
    const { pieces, openingOffset, grey, colored, cross } = this.pictures;
    this.pieces = pieces.map(piece => new Sprite(piece));
    this.opening.position = new Vector(-openingOffset, -openingOffset);
    this.colors = [
      ...colored.map(
        (part, i) => new Sprite(part, new Vector(...getPiecePlace(i)))
      ),
      new Sprite(cross),
    ];
    this.open.addChild(new Sprite(grey));
    this.colors.forEach((color, i) => {
      color.isVisible = i < colors;
      this.open.addChild(color);
    });

    [...this.pieces, this.opening, this.open].forEach(part => {
      part.isVisible = false;
      this.addChild(part);
    });
    this.on(TickEvent, ({ currentTime }) => this.update(currentTime));
  }

  /** The four pieces come from all sides and become the map, which opens */
  public assemble(onEnd: () => void): void {
    const together = FLY_MS + (this.pieces.length - 1) * FLY_DELAY + PAUSE_MS;
    const { opening } = this.pictures;
    this.play(time => {
      this.pieces.forEach((piece, i) => {
        const done = (time - i * FLY_DELAY) / FLY_MS;
        const t = Math.min(Math.max(done, 0), 1);
        const left = (1 - t) * (1 - t);
        const [x, y] = getPiecePlace(i);
        const [fromX, fromY] = STARTS[i];
        piece.position = new Vector(
          this.round(x + fromX * left),
          this.round(y + fromY * left)
        );
        piece.isVisible = done > 0 && time < together;
      });
      const frame = Math.floor((time - together) / OPENING_FRAME_MS);
      this.opening.isVisible = frame >= 0;
      if (frame >= 0) {
        this.opening.texture = opening[Math.min(frame, opening.length - 1)];
      }
      return frame < opening.length;
    }, onEnd);
  }

  /** @param color From 1. The last one is the cross. */
  public addColor(color: number, onEnd: () => void): void {
    this.unfold();
    const part = this.colors[color - 1];
    const isCross = color === this.colors.length;
    this.play(
      time => {
        const at = time - COLOR_DELAY;
        if (isCross) {
          const blink = Math.floor(at / BLINK_MS);
          part.isVisible = blink >= 0 && blink % 2 === 0;
          return blink < BLINKS - 1;
        }
        part.isVisible = at > 0;
        part.opacity = Math.min(Math.max(at / COLOR_MS, 0), 1);
        return at < COLOR_MS;
      },
      () => {
        part.isVisible = true;
        part.opacity = 1;
        onEnd();
      }
    );
  }

  /** The end of what happens now, for those who do not want to wait */
  public finish(): void {
    if (!this.show) return;
    this.show = undefined;
    this.start = undefined;
    [...this.pieces, this.opening].forEach(part => (part.isVisible = false));
    this.unfold();
    const { onEnd } = this;
    this.onEnd = undefined;
    onEnd?.();
  }

  private unfold(): void {
    this.open.isVisible = true;
  }

  private play(show: (time: number) => boolean, onEnd: () => void): void {
    this.show = show;
    this.onEnd = onEnd;
    this.start = undefined;
  }

  private update(now: number): void {
    if (!this.show) return;
    this.start ??= now;
    if (!this.show(now - this.start)) {
      this.finish();
    }
  }

  /** To the pixels of the scene, which are smaller than its own */
  private round(value: number): number {
    return Math.round(value * this.contentScale) / this.contentScale;
  }

  override get width(): number {
    return MAP_SIZE * this.contentScale;
  }

  override get height(): number {
    return MAP_SIZE * this.contentScale;
  }
}
