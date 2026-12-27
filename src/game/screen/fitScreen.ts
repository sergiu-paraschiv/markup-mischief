export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TouchButtonPlace extends Rect {
  /** The key it stands for */
  key: string;
}

export interface ScreenFit {
  /** Where the canvas goes on the page */
  canvas: Rect;
  /** The part of the scene it shows. Whole numbers, so that pixels line up. */
  view: Rect;
  zoom: number;
  touchButtons: TouchButtonPlace[];
}

export interface ScreenFitOptions {
  /** Reserve space for the touch buttons */
  touch?: boolean;
  maxZoom?: number;
  /** Makes all pixels of the art equally big. Costs a little size. */
  wholePixels?: boolean;
  devicePixelRatio?: number;
}

export const TOUCH_KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  grab: ' ',
};

const GAP = 8;
const MIN_BUTTON = 44; // The smallest that is easy to hit with a finger
const MAX_BUTTON = 64;

type Screen = Pick<Rect, 'width' | 'height'>;
interface Arrangement {
  /** What is left for the canvas */
  free: Rect;
  touchButtons: TouchButtonPlace[];
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** One row under the board: move on the left, everything else on the right */
function buttonsBelow({ width, height }: Screen): Arrangement {
  const size = Math.floor(
    clamp((width - 8 * GAP) / 5, Math.min(MIN_BUTTON, width / 7), MAX_BUTTON)
  );
  const y = height - GAP - size;
  const fromLeft = (n: number) => GAP + n * (size + GAP);
  const fromRight = (n: number) => width - (n + 1) * (size + GAP);
  const button = (key: string, x: number) => ({
    key,
    x,
    y,
    width: size,
    height: size,
  });

  return {
    free: { x: 0, y: 0, width, height: Math.max(1, y - GAP) },
    touchButtons: [
      button(TOUCH_KEYS.left, fromLeft(0)),
      button(TOUCH_KEYS.right, fromLeft(1)),
      button(TOUCH_KEYS.down, fromRight(2)),
      button(TOUCH_KEYS.grab, fromRight(1)),
      button(TOUCH_KEYS.up, fromRight(0)),
    ],
  };
}

/** Two columns on each side of the board, low enough for the thumbs */
function buttonsBeside({ width, height }: Screen): Arrangement {
  const size = Math.floor(
    clamp(height / 6, Math.min(MIN_BUTTON, height / 3), MAX_BUTTON)
  );
  const side = 2 * size + 3 * GAP;
  const low = height - 2 * GAP - size;
  const high = low - GAP - size;
  const right = width - GAP - size;
  const button = (key: string, x: number, y: number) => ({
    key,
    x,
    y,
    width: size,
    height: size,
  });

  return {
    free: { x: side, y: 0, width: Math.max(1, width - 2 * side), height },
    touchButtons: [
      button(TOUCH_KEYS.left, GAP, low),
      button(TOUCH_KEYS.right, 2 * GAP + size, low),
      button(TOUCH_KEYS.down, right, high),
      button(TOUCH_KEYS.grab, right - GAP - size, low),
      button(TOUCH_KEYS.up, right, low),
    ],
  };
}

/**
 * Shows the part of the scene that matters as big as the screen allows.
 * Touch buttons get a place of their own, wherever that costs the least size,
 * so they never cover the board or its buttons.
 */
export function fitScreen(
  screen: Screen,
  focus: Rect,
  options: ScreenFitOptions = {}
): ScreenFit {
  const {
    touch,
    maxZoom = Infinity,
    wholePixels,
    devicePixelRatio = 1,
  } = options;

  const zoomIn = ({ free }: Arrangement) =>
    Math.min(free.width / focus.width, free.height / focus.height, maxZoom);
  const arrangements = touch
    ? [buttonsBeside(screen), buttonsBelow(screen)]
    : [{ free: { x: 0, y: 0, ...screen }, touchButtons: [] }];
  const best = arrangements.reduce((a, b) => (zoomIn(b) > zoomIn(a) ? b : a));
  const { free, touchButtons } = best;

  let zoom = zoomIn(best);
  if (wholePixels && zoom * devicePixelRatio >= 1) {
    zoom = Math.floor(zoom * devicePixelRatio) / devicePixelRatio;
  }

  // The canvas takes all the free space and shows what is around the focus too
  // With whole pixels nothing may stay empty at the edges, so it goes a bit over
  const round = wholePixels ? Math.ceil : Math.floor;
  const width = Math.max(1, round(free.width / zoom));
  const height = Math.max(1, round(free.height / zoom));
  return {
    zoom,
    touchButtons,
    view: {
      x: Math.floor(focus.x + (focus.width - width) / 2),
      y: Math.floor(focus.y + (focus.height - height) / 2),
      width,
      height,
    },
    canvas: {
      x: free.x + (free.width - width * zoom) / 2,
      y: free.y + (free.height - height * zoom) / 2,
      width: width * zoom,
      height: height * zoom,
    },
  };
}

/** How much of the screen above the focus is free for something else */
export const getRoomAbove = ({ canvas, view, zoom }: ScreenFit, focus: Rect) =>
  canvas.y + (focus.y - view.y) * zoom;

/** The part of a scene that must be visible: all of it if it doesn't say */
export function getFocus(scene: object | undefined, all: Screen): Rect {
  return (
    (scene as { focus?: Rect } | undefined)?.focus ?? {
      x: 0,
      y: 0,
      width: all.width,
      height: all.height,
    }
  );
}

/** The focus for something in the middle of an area, with a margin around it */
export function focusOnCenter(area: Screen, content: Screen, margin: number) {
  const width = content.width + 2 * margin;
  const height = content.height + 2 * margin;
  return {
    x: (area.width - width) / 2,
    y: (area.height - height) / 2,
    width,
    height,
  };
}
