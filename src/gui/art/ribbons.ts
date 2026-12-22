import { Texture } from '@engine/loaders';
import { createTexture, cut, enlarge } from './sheets';

/** `banner` is as low as one line of text. `scroll` is a tall piece of paper. */
export type RibbonStyle = 'banner' | 'scroll';
/** `folded` ends in a tail behind the ribbon. A `cut` scroll is a torn one. */
export type RibbonEnd = 'folded' | 'torn' | 'cut';
export type Direction = 'up' | 'down';

export interface SectionShape {
  width: number;
  /** Whether it is higher or lower than the section before it */
  step: Direction;
  /** Whether it lies over the section before it, instead of under it */
  isInFront: boolean;
}

export interface RibbonShape {
  style: RibbonStyle;
  sections: SectionShape[];
  start: RibbonEnd;
  end: RibbonEnd;
  /** Whether the tails are above or below the sections they belong to */
  tails: Direction;
  /** Only for scrolls. Banners are always 12 high. */
  height: number;
}

export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A part of the sheet that can become longer in the middle */
interface Piece {
  /** What is above the middle, below the middle, and how high they are */
  top: Texture;
  middle?: Texture;
  bottom?: Texture;
}

/** How far apart two levels are */
const STEP = 5;
export const BANNER_HEIGHT = 12;
const FILL_WIDTH = 32;
const FOLD_WIDTH = 32;

/**
 * There are two sets of folds: in one the upper level is in front of the lower
 * one, in the other it is behind. A fold is as high as both levels together.
 */
type Fold = 'upperInFront' | 'lowerInFront';
const FOLD_ROWS = {
  banner: { upperInFront: 11, lowerInFront: 38 },
  scroll: {
    upperInFront: { top: [85, 9], middle: 96, bottom: [130, 14] },
    lowerInFront: { top: [176, 14], middle: 192, bottom: [226, 9] },
  },
};

function getFold(style: RibbonStyle, fold: Fold, x: number, width: number) {
  if (style === 'banner') {
    const y = FOLD_ROWS.banner[fold];
    return { top: cut(x, y, width, BANNER_HEIGHT + STEP) };
  }
  const { top, middle, bottom } = FOLD_ROWS.scroll[fold];
  return {
    top: cut(x, top[0], width, top[1]),
    middle: cut(x, middle, width, 32),
    bottom: cut(x, bottom[0], width, bottom[1]),
  };
}

/** Between two sections, and how much of it belongs to the left one */
function getJoint(style: RibbonStyle, { step, isInFront }: SectionShape) {
  // The section in front is the upper one if it is left of a step down, ...
  const isLowerInFront = isInFront === (step === 'down');
  const fold = isLowerInFront ? 'lowerInFront' : 'upperInFront';
  const bannerEdge = isInFront
    ? { upperInFront: 16, lowerInFront: 15 }
    : { upperInFront: 15, lowerInFront: 17 };
  return {
    piece: getFold(style, fold, isInFront ? 415 : 381, FOLD_WIDTH),
    edge: style === 'banner' ? bannerEdge[fold] : 16,
  };
}

/** One end, how wide it is, and how much of that is a tail */
function getEnd(
  { style, tails }: RibbonShape,
  end: RibbonEnd,
  side: 'left' | 'right'
): { piece: Piece; width: number; tail: number } {
  const isLeft = side === 'left';
  const isBanner = style === 'banner';
  if (end === 'folded') {
    const width = isBanner ? 23 : 22;
    const x = isLeft ? (isBanner ? 324 : 325) : 349;
    const fold = tails === 'down' ? 'upperInFront' : 'lowerInFront';
    return { piece: getFold(style, fold, x, width), width, tail: width - 14 };
  }
  if (!isBanner) {
    const x = isLeft ? 457 : 481;
    const piece = {
      top: cut(x, 80, 22, 14),
      middle: cut(x, 96, 22, 32),
      bottom: cut(x, 130, 22, 4),
    };
    return { piece, width: 22, tail: 0 };
  }
  const { x, y, width } =
    end === 'cut'
      ? { x: isLeft ? 460 : 480, y: 11, width: 20 }
      : { x: isLeft ? 461 : 481, y: 43, width: 18 };
  return { piece: { top: cut(x, y, width, BANNER_HEIGHT) }, width, tail: 0 };
}

const getFill = (style: RibbonStyle): Piece =>
  style === 'banner'
    ? { top: cut(512, 11, FILL_WIDTH, BANNER_HEIGHT) }
    : {
        top: cut(513, 85, FILL_WIDTH, 9),
        middle: cut(513, 96, FILL_WIDTH, 32),
        bottom: cut(513, 130, FILL_WIDTH, 9),
      };

/** Puts a ribbon together, and says where its sections are */
export function createRibbonPicture(
  shape: RibbonShape,
  scale: number
): { texture: Texture; places: Place[] } {
  const { style, sections, tails } = shape;
  const height = style === 'banner' ? BANNER_HEIGHT : shape.height;
  const start = getEnd(shape, shape.start, 'left');
  const end = getEnd(shape, shape.end, 'right');
  const joints = sections.slice(1).map(section => getJoint(style, section));

  let x = start.tail;
  let level = 0;
  const levels: number[] = [];
  const places = sections.map(({ width, step }, i) => {
    if (i > 0) {
      level += step === 'down' ? STEP : -STEP;
    }
    levels.push(level);
    // The pieces at both sides must have space
    const left = i > 0 ? FOLD_WIDTH - joints[i - 1].edge : start.width - x;
    const right = joints[i]?.edge ?? end.width - end.tail;
    const place = { x, y: level, width: Math.max(width, left + right), height };
    x += place.width;
    return place;
  });

  const tailStep = tails === 'down' ? STEP : -STEP;
  if (start.tail) levels.push(places[0].y + tailStep);
  if (end.tail) levels.push(places[places.length - 1].y + tailStep);
  const highest = Math.min(...levels);
  places.forEach(place => (place.y -= highest));

  const totalWidth = x + end.tail;
  const totalHeight = Math.max(...levels) - highest + height;
  const texture = createTexture(totalWidth, totalHeight, context => {
    /** Replaces what is there with a piece, made as high as needed */
    const draw = (
      { top, middle, bottom }: Piece,
      left: number,
      y: number,
      width: number,
      pieceHeight: number
    ) => {
      context.save();
      context.beginPath();
      context.rect(left, y, width, pieceHeight);
      context.clip();
      context.clearRect(left, y, width, pieceHeight);
      if (middle && bottom) {
        for (let part = top.height; part < pieceHeight; part += middle.height) {
          context.drawImage(middle.data, left, y + part);
        }
        const last = y + pieceHeight - bottom.height;
        context.clearRect(left, last, width, bottom.height);
        context.drawImage(bottom.data, left, last);
      }
      context.drawImage(top.data, left, y);
      context.restore();
    };

    const fill = getFill(style);
    for (const place of places) {
      const last = place.x + place.width;
      for (let left = place.x + 14; left < last; left += FILL_WIDTH) {
        const width = Math.min(FILL_WIDTH, last - left);
        draw(fill, left, place.y, width, height);
      }
    }
    joints.forEach(({ piece, edge }, i) => {
      const y = Math.min(places[i].y, places[i + 1].y);
      draw(piece, places[i + 1].x - edge, y, FOLD_WIDTH, height + STEP);
    });

    const drawEnd = ({ piece, width, tail }: typeof end, left: number) => {
      const place = places[left === 0 ? 0 : places.length - 1];
      const y = place.y + (tail && tails === 'up' ? -STEP : 0);
      draw(piece, left, y, width, height + (tail && STEP));
    };
    drawEnd(start, 0);
    drawEnd(end, totalWidth - end.width);
  });

  return {
    texture: enlarge(texture, scale),
    places: places.map(place => ({
      x: place.x * scale,
      y: place.y * scale,
      width: place.width * scale,
      height: place.height * scale,
    })),
  };
}
