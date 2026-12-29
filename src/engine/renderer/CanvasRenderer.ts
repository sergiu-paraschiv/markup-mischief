import { Element, Query, Vector, WorkLoop } from '@engine/core';
import {
  CanvasItem,
  Sprite,
  AnimatedSprite,
  ClipRegion,
  isCanvasItemClipMask,
  Node2D,
} from '@engine/elements';
import type { Texture } from '@engine/loaders';
import { AnyContext2D, createCanvas } from '@engine/utils';
import TickEvent from './TickEvent';
import { globalCanvasPool } from './CanvasPool';
import EnlargedImages from './EnlargedImages';
import { globalRenderCache } from './RenderCache';

/** Where a magnified part of the scene starts, and how much bigger it is */
interface Space {
  x: number;
  y: number;
  scale: number;
}
const SCENE: Space = { x: 0, y: 0, scale: 1 };

/** An item with its place on the canvas and everything its parents add to it */
interface PlacedItem {
  item: CanvasItem;
  depth: number;
  /** In the pixels of its space */
  x: number;
  y: number;
  space: Space;
  opacity: number;
  /** Set when the item is drawn from the cache, together with its content */
  cacheKey: string | undefined;
}

/** A page element with its place on the page */
interface PlacedElement {
  element: HTMLElement;
  left: number;
  top: number;
  zoom: number;
  /** In its own pixels, for masks */
  width: number;
  height: number;
}

/** A picture of an item that is shown over the canvas */
interface SharpPicture {
  canvas: HTMLCanvasElement;
  cacheKey: string;
}

/** How much bigger than its place a sharp picture may be */
const SHARP_GROWTH = 1.08;
const EPSILON = 0.001;
const isWhole = (value: number) =>
  Math.abs(value - Math.round(value)) < EPSILON;

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What was just drawn, for those who draw something over it */
export interface RenderedFrame {
  canvas: HTMLCanvasElement;
  /** The point of the scene in the top left */
  origin: Vector;
  currentTime: number;
}

export default class CanvasRenderer {
  /** Called after each frame */
  onRendered: ((frame: RenderedFrame) => void) | undefined;

  private rootDOM: HTMLElement;
  private canvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D;

  private rootElement?: Element;
  private workLoop: WorkLoop;
  private origin = new Vector(0, 0);

  // Render statistics (current frame)
  private renderCount = 0;
  private cacheHitCount = 0;

  // Previous frame statistics (for external queries)
  private prevRenderCount = 0;
  private prevCacheHitCount = 0;

  // Track attached DOM elements
  private attachedDOMElements = new Set<HTMLElement>();
  private maskElements = new Set<HTMLElement>();
  private zooms = new WeakMap<HTMLElement, number>();
  private sharpPictures = new WeakMap<CanvasItem, SharpPicture>();
  private devicePixelRatio: number | undefined;
  private clipPaths = new WeakMap<HTMLElement, string>();
  private tintedTextures = new WeakMap<
    CanvasImageSource,
    Map<string, CanvasImageSource>
  >();

  constructor(
    canvas: HTMLCanvasElement,
    rootDOM: HTMLElement,
    private zoom: number
  ) {
    this.workLoop = new WorkLoop(this.render.bind(this));

    this.rootDOM = rootDOM;
    this.rootDOM.style.isolation = 'isolate'; // Create stacking context for clipping

    this.canvas = canvas;
    this.canvas.style.display = 'block';
    this.canvas.style.imageRendering = 'pixelated';

    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('CanvasRenderingContext2D could not be obtained!');
    }

    this.context = context;
    this.context.imageSmoothingEnabled = false;
  }

  /** Sets how much of the scene is visible and the point in the top left */
  setViewport(viewport: Vector, origin = new Vector(0, 0)): void {
    this.origin = origin;
    this.canvas.width = viewport.width;
    this.canvas.height = viewport.height;
    // Resizing resets the context
    this.context.imageSmoothingEnabled = false;
    this.canvas.style.width = viewport.width * this.zoom + 'px';
    this.canvas.style.height = viewport.height * this.zoom + 'px';
  }

  setZoom(zoom: number): void {
    this.zoom = zoom;
  }

  /**
   * From then on, things with a `sharpMiddle` are shown with whole pixels of
   * the screen. Without it everything is drawn on the canvas.
   */
  setDevicePixelRatio(devicePixelRatio: number): void {
    this.devicePixelRatio = devicePixelRatio;
  }

  getElement(): HTMLElement {
    return this.canvas;
  }

  globalToLocalPoint(point: Vector): Vector {
    let x = point.x;
    let y = point.y;

    const containerRect = this.canvas.getBoundingClientRect();
    x -= containerRect.left;
    y -= containerRect.top;

    return new Vector(
      Math.round(x / this.zoom + this.origin.x),
      Math.round(y / this.zoom + this.origin.y)
    );
  }

  localToGlobalPoint(point: Vector): Vector {
    return point.sub(this.origin).mul(this.zoom);
  }

  setRootElement(element: Element): void {
    this.rootElement = element;
  }

  start(maxFps: number): void {
    this.workLoop.start(maxFps);
  }

  getRenderStats() {
    return {
      renderCount: this.prevRenderCount,
      cacheHitCount: this.prevCacheHitCount,
    };
  }

  /**
   * Lists an element and everything below it with its place on the canvas.
   * Goes no deeper than a cached item, which is drawn with all its content.
   */
  private place(
    element: Element,
    depth: number,
    x: number,
    y: number,
    space: Space,
    opacity: number,
    placed: PlacedItem[]
  ): void {
    if (element.isHidden) {
      return;
    }

    let cacheKey: string | undefined;
    if (element instanceof Node2D) {
      const { x: ownX, y: ownY } = element.ownPosition;
      x += ownX;
      y += ownY;
      opacity *= element.ownOpacity;
      if (element.cacheable && element.width >= 1 && element.height >= 1) {
        cacheKey = element.cacheKey;
      }
    }

    if (element instanceof CanvasItem) {
      placed.push({ item: element, depth, x, y, space, opacity, cacheKey });
    }

    if (!cacheKey) {
      this.placeChildren(element, depth, x, y, space, opacity, placed);
    }
  }

  private placeChildren(
    element: Element,
    depth: number,
    x: number,
    y: number,
    space: Space,
    opacity: number,
    placed: PlacedItem[]
  ): void {
    if (element instanceof Node2D && element.contentScale !== 1) {
      // Everything inside is placed in pixels of its own, and drawn bigger
      space = {
        x: Math.floor(space.x + x * space.scale),
        y: Math.floor(space.y + y * space.scale),
        scale: space.scale * element.contentScale,
      };
      x = 0;
      y = 0;
    }
    for (const child of element.children) {
      this.place(child, depth + child.depth, x, y, space, opacity, placed);
    }
  }

  private drawAll(context: AnyContext2D, placed: PlacedItem[]): void {
    placed.sort((a, b) => a.depth - b.depth);
    for (const item of placed) {
      const { space } = item;
      if (space !== SCENE) {
        context.save();
        context.translate(space.x, space.y);
        context.scale(space.scale, space.scale);
      }
      if (item.cacheKey) {
        this.drawCachedItem(context, item, item.cacheKey);
      } else {
        this.drawItem(context, item);
      }
      if (space !== SCENE) {
        context.restore();
      }
    }
  }

  private drawItem(context: AnyContext2D, placed: PlacedItem): void {
    const { item, x, y } = placed;
    this.renderCount++;

    if (item instanceof AnimatedSprite) {
      const frame = item.currentFrame;
      if (frame) {
        this.drawTexture(
          context,
          placed,
          item,
          frame.texture,
          item.flipH ? -1 : 1,
          item.flipV ? -1 : 1
        );
      }
    } else if (item instanceof Sprite) {
      this.drawTexture(context, placed, item, item.texture, 1, 1);
    } else {
      // Items that draw themselves do so at their position in the scene, which
      // is not where they go while they are drawn into a cache.
      const position = item instanceof Node2D ? item.position : { x, y };
      context.save();
      context.translate(x - position.x, y - position.y);
      item.draw(context);
      context.restore();
    }
  }

  private drawCachedItem(
    context: AnyContext2D,
    { item, x, y, space, opacity }: PlacedItem,
    cacheKey: string
  ): void {
    let image = globalRenderCache.get(cacheKey);

    if (image) {
      this.cacheHitCount++;
    } else {
      const { width, height } = item as Node2D;
      const temp = globalCanvasPool.getCanvas(width, height, 'cache');

      // Its own place and opacity are applied when drawing the cached image
      const content: PlacedItem[] = [
        {
          item,
          depth: 0,
          x: 0,
          y: 0,
          space: SCENE,
          opacity: 1,
          cacheKey: undefined,
        },
      ];
      this.placeChildren(item, 0, 0, 0, SCENE, 1, content);
      this.drawAll(temp.context, content);

      globalRenderCache.set(cacheKey, temp.canvas, width, height);
      globalCanvasPool.releaseCanvas(temp.canvas);
      image = globalRenderCache.get(cacheKey);
    }

    if (image) {
      const { width, height } = image;
      context.globalAlpha = opacity;
      const size = { width, height };
      drawSnapped(context, image, size, x, y, width, height, space.scale);
      context.globalAlpha = 1;
    }
  }

  /** The size of its pixels on the screen, if it can't be drawn as it is */
  private getSharpSize({ item, space, cacheKey }: PlacedItem) {
    const { devicePixelRatio } = this;
    if (
      !devicePixelRatio ||
      !cacheKey ||
      !(item instanceof Node2D) ||
      item.sharpMiddle === undefined
    ) {
      return undefined;
    }
    const canvasPixel = this.zoom * devicePixelRatio;
    const size = canvasPixel * space.scale;
    // Below that there is no whole size that shows all of it
    if (size < 1 || (isWhole(canvasPixel) && isWhole(space.scale))) {
      return undefined;
    }
    const bigger = Math.ceil(size - EPSILON);
    return bigger <= size * SHARP_GROWTH ? bigger : Math.floor(size);
  }

  private findSharp(placed: PlacedItem[]): Map<PlacedItem, number> {
    const sharp = new Map<PlacedItem, number>();
    if (this.devicePixelRatio) {
      for (const item of placed) {
        const size = item.cacheKey && this.getSharpSize(item);
        if (size) sharp.set(item, size);
      }
    }
    return sharp;
  }

  private getSharpPicture({ item }: PlacedItem, cacheKey: string) {
    let picture = this.sharpPictures.get(item);
    if (!picture) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.pointerEvents = 'none';
      canvas.style.imageRendering = 'pixelated';
      picture = { canvas, cacheKey: '' };
      this.sharpPictures.set(item, picture);
    }
    if (picture.cacheKey !== cacheKey) {
      picture.cacheKey = cacheKey;
      const { width, height } = item as Node2D;
      // This also empties it
      picture.canvas.width = Math.ceil(width);
      picture.canvas.height = Math.ceil(height);
      const context = picture.canvas.getContext('2d');
      if (context) {
        const place = { depth: 0, x: 0, y: 0, space: SCENE, opacity: 1 };
        this.drawCachedItem(context, { item, ...place, cacheKey }, cacheKey);
      }
    }
    return picture.canvas;
  }

  private drawTexture(
    context: AnyContext2D,
    placed: PlacedItem,
    sprite: Sprite | AnimatedSprite,
    texture: Texture,
    flipX: 1 | -1,
    flipY: 1 | -1
  ): void {
    const { width, height } = texture;
    if (width === 0 || height === 0) {
      return;
    }

    const x = Math.floor(placed.x);
    const y = Math.floor(placed.y);
    const { clipRegion, scale, fillColor } = sprite;
    const image = fillColor ? this.getTinted(texture, fillColor) : texture.data;

    if (!clipRegion && flipX === 1 && flipY === 1) {
      context.globalAlpha = placed.opacity;
      drawSnapped(
        context,
        image,
        texture,
        x,
        y,
        width * scale.x,
        height * scale.y,
        placed.space.scale
      );
      context.globalAlpha = 1;
      return;
    }

    const masks = clipRegion ? [clipRegion].flat() : [];
    const maskItems = masks.filter(isCanvasItemClipMask).map(m => m.item);
    const rectangles = masks.filter(
      (mask): mask is ClipRegion => !isCanvasItemClipMask(mask)
    );

    const drawClipped = (
      target: AnyContext2D,
      left: number,
      top: number,
      scaleX: number,
      scaleY: number
    ) => {
      target.save();
      target.translate(left, top);
      if (rectangles.length > 0) {
        // Relative to the sprite: 0,0 is its top left corner
        target.beginPath();
        for (const r of rectangles) {
          target.rect(
            r.x * scaleX,
            r.y * scaleY,
            r.width * scaleX,
            r.height * scaleY
          );
        }
        target.clip();
      }
      // Mirrored by position: Safari 14 garbles a canvas drawn at a negative size
      const drawnWidth = width * scaleX;
      const drawnHeight = height * scaleY;
      target.scale(flipX, flipY);
      target.drawImage(
        image,
        flipX === 1 ? 0 : -drawnWidth,
        flipY === 1 ? 0 : -drawnHeight,
        drawnWidth,
        drawnHeight
      );
      target.restore();
    };

    if (maskItems.length === 0) {
      context.globalAlpha = placed.opacity;
      drawClipped(context, x, y, scale.x, scale.y);
      context.globalAlpha = 1;
      return;
    }

    // Other items decide what is visible: draw the sprite, then keep only what
    // lies under them
    const sprited = globalCanvasPool.getCanvas(width, height);
    drawClipped(sprited.context, 0, 0, 1, 1);

    const mask = globalCanvasPool.getCanvas(width, height, 'mask');
    mask.context.save();
    mask.context.translate(-x, -y);
    // The other items are placed in the scene, not in the space of the sprite
    const { space } = placed;
    mask.context.scale(1 / space.scale, 1 / space.scale);
    mask.context.translate(-space.x, -space.y);
    for (const item of maskItems) {
      this.drawInPlace(mask.context, item);
    }
    mask.context.restore();

    sprited.context.globalCompositeOperation = 'destination-in';
    sprited.context.drawImage(mask.canvas, 0, 0);

    context.globalAlpha = placed.opacity;
    context.drawImage(sprited.canvas, x, y, width * scale.x, height * scale.y);
    context.globalAlpha = 1;
    globalCanvasPool.releaseCanvas(mask.canvas);
    globalCanvasPool.releaseCanvas(sprited.canvas);
  }

  /** Draws an item with its content where it is in the scene */
  drawInPlace(context: AnyContext2D, item: CanvasItem): void {
    if (!item.isVisible) {
      return;
    }

    const parent = Query.parentByType(Node2D, item);
    const { x, y } = parent?.position ?? new Vector();
    const scale = item instanceof Node2D ? item.globalScale : 1;
    const placed: PlacedItem[] = [];
    const opacity = parent?.opacity ?? 1;
    if (scale === 1) {
      this.place(item, 0, x, y, SCENE, opacity, placed);
    } else {
      this.place(item, 0, 0, 0, { x, y, scale }, opacity, placed);
    }
    this.drawAll(context, placed);
  }

  /** The shape of a texture in a single colour */
  private getTinted(texture: Texture, color: string): CanvasImageSource {
    const { data, width, height } = texture;
    let tints = this.tintedTextures.get(data);
    const known = tints?.get(color);
    if (known) {
      return known;
    }

    const { canvas, context } = createCanvas(width, height);
    context.drawImage(data, 0, 0);
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);

    if (!tints) {
      tints = new Map();
      this.tintedTextures.set(data, tints);
    }
    tints.set(color, canvas);
    return canvas;
  }

  private render(currentTime: number) {
    // Save previous frame's statistics before resetting
    this.prevRenderCount = this.renderCount;
    this.prevCacheHitCount = this.cacheHitCount;

    // Reset render statistics for this frame
    this.renderCount = 0;
    this.cacheHitCount = 0;

    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (!this.rootElement) {
      return;
    }

    this.rootElement.dispatchEvent(new TickEvent(currentTime));

    const placed: PlacedItem[] = [];
    if (!this.rootElement.isHidden) {
      this.placeChildren(this.rootElement, 0, 0, 0, SCENE, 1, placed);
    }
    const sharp = this.findSharp(placed);
    this.context.save();
    this.context.translate(-this.origin.x, -this.origin.y);
    this.drawAll(
      this.context,
      sharp.size > 0 ? placed.filter(item => !sharp.has(item)) : placed
    );
    this.context.restore();

    if (sharp.size > 0) {
      // Else drawing has done it
      placed.sort((a, b) => a.depth - b.depth);
    }
    this.updateDOMElements(placed, sharp);
    const { canvas, origin } = this;
    this.onRendered?.({ canvas, origin, currentTime });

    // Release all temp canvases after rendering is complete
    globalCanvasPool.releaseAll();
  }

  private updateDOMElements(
    placed: PlacedItem[],
    sharp: Map<PlacedItem, number>
  ): void {
    const withDOM = placed.filter(
      item => item.item.attachedDOM ?? sharp.has(item)
    );
    const elements: HTMLElement[] = [];

    if (withDOM.length > 0) {
      // Measured once, before anything is changed: measuring after a change
      // makes the browser lay out the whole page again.
      const canvasRect = this.canvas.getBoundingClientRect();
      const rootRect = this.rootDOM.getBoundingClientRect();
      const origin = new Vector(
        canvasRect.left - rootRect.left - this.origin.x * this.zoom,
        canvasRect.top - rootRect.top - this.origin.y * this.zoom
      );
      for (const item of withDOM) {
        const size = sharp.get(item);
        if (size && item.cacheKey) {
          const picture = this.getSharpPicture(item, item.cacheKey);
          const place = this.placeSharp(item, size, origin, rootRect);
          setStyle(picture, 'opacity', `${item.opacity}`);
          this.updateDOMElement({ element: picture, ...place });
          elements.push(picture);
        }
        const element = item.item.attachedDOM;
        if (element) {
          const place = this.placeOnPage(item, origin);
          this.updateDOMElement({ element, ...place });
          elements.push(element);
        }
      }
    }

    // Clean up DOM elements that are no longer visible
    this.cleanupDetachedDOMElements(new Set(elements));

    // Apply masking to hide elements behind masks
    this.applyMasking(elements);
  }

  /** Converts canvas coordinates to screen coordinates */
  private placeOnPage({ item, x, y, space }: PlacedItem, origin: Vector) {
    const { attachedDOMOffset: offset } = item;
    const zoom = this.zoom * space.scale;
    const { width, height } =
      item instanceof Node2D ? item : { width: 0, height: 0 };
    return {
      left: (x + offset.x) * zoom + space.x * this.zoom + origin.x,
      top: (y + offset.y) * zoom + space.y * this.zoom + origin.y,
      zoom,
      width,
      height,
    };
  }

  /** In the middle of its place, exactly on the pixels of the screen */
  private placeSharp(
    { item, x, y, space }: PlacedItem,
    size: number,
    origin: Vector,
    root: DOMRect
  ) {
    const { width, height, sharpMiddle = 0 } = item as Node2D;
    const { devicePixelRatio = 1 } = this;
    const zoom = size / devicePixelRatio;
    const spare = this.zoom * space.scale - zoom;
    const snap = (value: number, start: number) =>
      Math.round((start + value) * devicePixelRatio) / devicePixelRatio - start;
    return {
      left: snap(
        (x * space.scale + space.x) * this.zoom +
          origin.x +
          (width / 2) * spare,
        root.left
      ),
      top: snap(
        (y * space.scale + space.y) * this.zoom +
          origin.y +
          sharpMiddle * spare,
        root.top
      ),
      zoom,
      width,
      height,
    };
  }

  private updateDOMElement({
    element: domElement,
    left,
    top,
    zoom,
    width,
    height,
  }: PlacedElement): void {
    const isMaskElement = domElement.hasAttribute('data-mask');
    const noAutoPosition = domElement.hasAttribute('data-no-auto-position');

    if (!this.attachedDOMElements.has(domElement)) {
      // Set up the DOM element for absolute positioning
      domElement.style.position = 'absolute';

      // Only append to rootDOM if element doesn't already have a parent
      // This allows form elements to contain input elements as children
      if (!domElement.parentElement) {
        this.rootDOM.appendChild(domElement);
      }

      this.attachedDOMElements.add(domElement);

      // Track if this is a mask element
      if (isMaskElement) {
        this.maskElements.add(domElement);
      }
    }

    // Skip positioning if element has data-no-auto-position attribute
    if (noAutoPosition) {
      setStyle(domElement, 'display', 'block');
      return;
    }

    // Apply the position to the DOM element
    setStyle(domElement, 'left', `${left}px`);
    setStyle(domElement, 'top', `${top}px`);

    // Store dimensions as data attributes for clip-path calculation
    if (isMaskElement) {
      domElement.dataset['maskX'] = left.toString();
      domElement.dataset['maskY'] = top.toString();
      domElement.dataset['maskWidth'] = (width * zoom).toString();
      domElement.dataset['maskHeight'] = (height * zoom).toString();
    }

    // Apply zoom scaling via transform
    setStyle(domElement, 'transform', `scale(${zoom})`);
    this.zooms.set(domElement, zoom);
    setStyle(domElement, 'transformOrigin', 'left top');
    setStyle(domElement, 'display', 'block');
  }

  private cleanupDetachedDOMElements(
    visibleItemsWithDOM: Set<HTMLElement>
  ): void {
    // Remove DOM elements that are no longer in the render tree
    for (const domElement of this.attachedDOMElements) {
      if (!visibleItemsWithDOM.has(domElement)) {
        if (domElement.parentElement === this.rootDOM) {
          this.rootDOM.removeChild(domElement);
        }
        this.attachedDOMElements.delete(domElement);
        this.maskElements.delete(domElement);
      }
    }
  }

  /**
   * Cuts the areas of masks out of the DOM elements behind them
   * @param elements All DOM elements, from back to front
   */
  private applyMasking(elements: HTMLElement[]): void {
    const maskRects: Rect[] = [];
    const clipPaths = new Map<HTMLElement, string>();

    // From front to back, so that the masks so far are those in front. Measures
    // everything before changing anything: see updateDOMElements()
    for (const element of [...elements].reverse()) {
      if (this.maskElements.has(element)) {
        const { dataset } = element;
        const left = parseFloat(dataset['maskX'] || '0');
        const top = parseFloat(dataset['maskY'] || '0');
        maskRects.push({
          left,
          top,
          right: left + parseFloat(dataset['maskWidth'] || '0'),
          bottom: top + parseFloat(dataset['maskHeight'] || '0'),
        });
      } else if (
        maskRects.length === 0 ||
        element.hasAttribute('data-interactive')
      ) {
        clipPaths.set(element, '');
      } else {
        clipPaths.set(element, this.getClipPath(element, maskRects));
      }
    }

    for (const [element, clipPath] of clipPaths) {
      if (this.clipPaths.get(element) !== clipPath) {
        this.clipPaths.set(element, clipPath);
        element.style.clipPath = clipPath;
      }
    }
  }

  private getClipPath(element: HTMLElement, maskRects: Rect[]): string {
    const { width, height } = element.getBoundingClientRect();
    const left = parseFloat(element.style.left || '0');
    const top = parseFloat(element.style.top || '0');
    const bounds = { left, top, right: left + width, bottom: top + height };

    // Holes must not overlap: two on top of each other would cancel out
    let holes: Rect[] = [];
    for (const maskRect of maskRects) {
      const hole = intersect(bounds, maskRect);
      if (hole) {
        holes = [...holes.flatMap(other => subtract(other, hole)), hole];
      }
    }
    if (holes.length === 0) {
      return '';
    }

    // Around the element one way and around every hole the other way.
    // Clip-path is applied before transform, so it needs unscaled coordinates.
    const zoom = this.zooms.get(element) ?? this.zoom;
    const point = (x: number, y: number) =>
      `${(x - left) / zoom}px ${(y - top) / zoom}px`;
    const corners = holes.flatMap(hole => [
      point(hole.left, hole.top),
      point(hole.left, hole.bottom),
      point(hole.right, hole.bottom),
      point(hole.right, hole.top),
      point(hole.left, hole.top),
      '0% 0%',
    ]);
    return `polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${corners.join(', ')})`;
  }
}

const enlargedImages = new EnlargedImages();

/**
 * Draws with all edges on whole pixels of the canvas. Where everything is, say,
 * 1.25 times as big, they would be between two pixels and look blurred.
 */
function drawSnapped(
  context: AnyContext2D,
  image: CanvasImageSource,
  size: { width: number; height: number },
  x: number,
  y: number,
  width: number,
  height: number,
  scale: number
): void {
  const left = Math.floor(x);
  const top = Math.floor(y);
  if (Number.isInteger(scale)) {
    context.drawImage(image, left, top, width, height);
    return;
  }
  const snap = (value: number) => Math.round(value * scale) / scale;
  const snappedLeft = snap(left);
  const snappedTop = snap(top);
  const snappedWidth = snap(left + width) - snappedLeft;
  const snappedHeight = snap(top + height) - snappedTop;
  const newWidth = Math.round(snappedWidth * scale);
  const newHeight = Math.round(snappedHeight * scale);
  if (newWidth < 1 || newHeight < 1) return;
  context.drawImage(
    enlargedImages.get(image, size.width, size.height, newWidth, newHeight),
    snappedLeft,
    snappedTop,
    snappedWidth,
    snappedHeight
  );
}

function setStyle(
  element: HTMLElement,
  property:
    | 'left'
    | 'top'
    | 'transform'
    | 'transformOrigin'
    | 'display'
    | 'opacity',
  value: string
) {
  if (element.style[property] !== value) {
    element.style[property] = value;
  }
}

function intersect(a: Rect, b: Rect): Rect | undefined {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  return left < right && top < bottom
    ? { left, top, right, bottom }
    : undefined;
}

/** What is left of a rectangle after cutting out another one: 0 to 4 pieces */
function subtract(rect: Rect, cut: Rect): Rect[] {
  const middle = intersect(rect, cut);
  if (!middle) {
    return [rect];
  }
  return [
    { ...rect, bottom: middle.top },
    { ...rect, top: middle.bottom },
    { ...middle, left: rect.left, right: middle.left },
    { ...middle, left: middle.right, right: rect.right },
  ].filter(r => r.left < r.right && r.top < r.bottom);
}
