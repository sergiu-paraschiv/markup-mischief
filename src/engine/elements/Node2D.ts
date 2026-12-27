import { Vector, Element, Query } from '@engine/core';
import { CanvasItem } from '@engine/renderer';

export interface ClipRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasItemClipMask {
  item: CanvasItem;
  position: Vector;
}

export type ClipMask = ClipRegion | CanvasItemClipMask;

export function isCanvasItemClipMask(
  mask: ClipMask
): mask is CanvasItemClipMask {
  return 'item' in mask && 'position' in mask;
}

export default class Node2D extends CanvasItem {
  private _position: Vector;
  private _translation: Vector;
  private _opacity = 1.0;
  private _scale: Vector = new Vector(1, 1);
  /**
   * How many times bigger everything in this node is: pictures, distances and
   * page elements. The node itself stays as it is, see `Magnifier` in the GUI
   * library. Use whole numbers, so that all pixels are equally big.
   */
  public contentScale = 1;
  private _fillColor: string | undefined = undefined;
  public clipRegion: ClipMask | ClipMask[] | undefined = undefined;

  // Caching support
  public cacheable = false;

  constructor(position?: Vector, children?: Element[]) {
    super(children);

    this._position = position || new Vector();
    this._translation = new Vector();
  }

  get cacheKey(): string | undefined {
    return undefined;
  }

  /**
   * Things with this never get pixels of different sizes, which makes letters
   * hard to read. Where the screen would need that, the renderer shows them on
   * their own, with the nearest whole size. It is the height around which they
   * stay in their place then. Only for nodes with a `cacheKey`.
   */
  get sharpMiddle(): number | undefined {
    return undefined;
  }

  get opacity(): number {
    let accumulatedOpacity = this._opacity;
    const parent = Query.parentByType(Node2D, this);
    if (parent) {
      accumulatedOpacity *= parent.opacity;
    }
    return accumulatedOpacity;
  }

  set opacity(value: number) {
    this._opacity = value;
  }

  /** Without the opacity of its parents */
  get ownOpacity(): number {
    return this._opacity;
  }

  get scale(): Vector {
    return this._scale;
  }

  set scale(value: Vector) {
    this._scale = value;
  }

  get ownPosition() {
    return this._position.add(this._translation);
  }

  /** How many times bigger than its own size it is in the scene */
  get globalScale(): number {
    return Query.parentByType(Node2D, this)?.scaleOfContent ?? 1;
  }

  private get scaleOfContent(): number {
    return this.globalScale * this.contentScale;
  }

  get position() {
    const ownPosition = this.ownPosition;
    const positionedParent = Query.parentByType(Node2D, this);
    if (positionedParent) {
      return positionedParent.position.add(
        ownPosition.mul(positionedParent.scaleOfContent)
      );
    }
    return ownPosition;
  }

  set position(newPosition: Vector) {
    this._position = newPosition;
  }

  get translation(): Vector {
    return this._translation;
  }

  set translation(newTranslation: Vector) {
    this._translation = newTranslation;
  }

  get fillColor(): string | undefined {
    // If this node has a fill color set, use it
    if (this._fillColor !== undefined) {
      return this._fillColor;
    }
    // Otherwise, inherit from parent
    const parent = Query.parentByType(Node2D, this);
    if (parent) {
      return parent.fillColor;
    }
    return undefined;
  }

  set fillColor(color: string | undefined) {
    this._fillColor = color;
  }

  // eslint-disable-next-line @typescript-eslint/class-literal-property-style
  get width() {
    return 0;
  }

  // eslint-disable-next-line @typescript-eslint/class-literal-property-style
  get height() {
    return 0;
  }

  get size() {
    return new Vector(this.width, this.height);
  }
}
