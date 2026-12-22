import { GlobalContext } from '@engine/core';
import { AssetsMap, Texture, TileMap } from '@engine/loaders';
import { AnyContext2D, createCanvas } from '@engine/utils';

const SHEETS = {
  boards: ['Wood and Paper UI - Boards', 'Wood and Paper'],
  buttons: ['Wood and Paper UI - Buttons', 'Wood and Paper'],
  all: ['Wood and Paper UI', 'Wood and Paper'],
  chars: ['Chars', 'Chars'],
};
export type SheetName = keyof typeof SHEETS;

function getSheet(name: SheetName): TileMap {
  const [asset, tilemap] = SHEETS[name];
  return GlobalContext.get<AssetsMap>('assets')[asset].tilemaps[tilemap];
}

export function getTile(sheet: SheetName, id: number): Texture {
  return getSheet(sheet).get(id) ?? Texture.empty();
}

/** Pictures made from another picture, so that each is made only once */
const derived = new WeakMap<object, Map<string, Texture>>();

function derive(
  source: object,
  key: string,
  width: number,
  height: number,
  draw: (context: AnyContext2D) => void
): Texture {
  let pictures = derived.get(source);
  if (!pictures) {
    pictures = new Map();
    derived.set(source, pictures);
  }
  let texture = pictures.get(key);
  if (!texture) {
    texture = createTexture(width, height, draw);
    pictures.set(key, texture);
  }
  return texture;
}

export function createTexture(
  width: number,
  height: number,
  draw: (context: AnyContext2D) => void
): Texture {
  const { canvas, context } = createCanvas(width, height);
  draw(context);
  return Texture.fromImage(canvas);
}

/** A part of a picture */
export function crop(
  texture: Texture,
  x: number,
  y: number,
  width: number,
  height: number
): Texture {
  if (
    texture.width === 0 ||
    (x === 0 && y === 0 && width === texture.width && height === texture.height)
  ) {
    return texture;
  }
  const key = `crop:${x}:${y}:${width}:${height}`;
  return derive(texture, key, width, height, context =>
    context.drawImage(texture.data, -x, -y)
  );
}

/** The same picture with bigger pixels */
export function enlarge(texture: Texture, scale: number): Texture {
  if (scale === 1 || texture.width === 0) {
    return texture;
  }
  const width = texture.width * scale;
  const height = texture.height * scale;
  return derive(texture, `enlarge:${scale}`, width, height, context =>
    context.drawImage(texture.data, 0, 0, width, height)
  );
}

/** The same picture with a transparent colour over it */
export function shade(texture: Texture, color: string): Texture {
  const { width, height } = texture;
  if (width === 0) {
    return texture;
  }
  return derive(texture, `shade:${color}`, width, height, context => {
    context.drawImage(texture.data, 0, 0);
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
  });
}

const TILE = 32;
/**
 * Where tiles lie on the big sheet: column, row, first tile, number of tiles.
 * Only the parts that do not start at the corner of a tile are listed.
 */
const PLACES = [
  // Banners and the scroll
  [10, 0, 9, 7],
  [10, 1, 46, 6],
  [10, 2, 83, 8],
  [10, 3, 120, 8],
  [10, 4, 151, 8],
  [10, 5, 171, 4],
  [10, 6, 193, 4],
  [10, 7, 215, 4],
  // Inventory
  [0, 9, 235, 5],
  [0, 10, 244, 3],
  [3, 10, 244, 1],
  [4, 10, 247, 1],
  [0, 11, 252, 5],
  [0, 13, 264, 5],
  [0, 14, 274, 5],
  // Bars
  [5, 12, 257, 7],
  [5, 13, 269, 5],
  [8, 14, 279, 3],
  // Slider
  [22, 0, 20, 3],
  [24, 1, 57, 1],
];

/**
 * One pixel of the scroll is grey in the Aseprite file by mistake. Only that
 * colour is painted over, so that the file can be corrected.
 */
const SPECK = { x: 472, y: 107 };
const SCROLL_COLOR = '#de9970';

/** A part of the big sheet, in pixels from its top left corner */
export function cut(
  x: number,
  y: number,
  width: number,
  height: number
): Texture {
  const key = `cut:${x}:${y}:${width}:${height}`;
  return derive(getSheet('all'), key, width, height, context => {
    for (const [column, row, first, count] of PLACES) {
      for (let i = 0; i < count; i += 1) {
        const left = (column + i) * TILE - x;
        const top = row * TILE - y;
        const isInside =
          left < width && top < height && left + TILE > 0 && top + TILE > 0;
        if (isInside) {
          context.drawImage(getTile('all', first + i).data, left, top);
        }
      }
    }
    const left = SPECK.x - x;
    const top = SPECK.y - y;
    if (left >= 0 && top >= 0 && left < width && top < height) {
      const [red, , blue] = context.getImageData(left, top, 1, 1).data;
      if (red === blue) {
        context.fillStyle = SCROLL_COLOR;
        context.fillRect(left, top, 1, 1);
      }
    }
  });
}
