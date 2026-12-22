import { deflate } from 'pako';

/** Writes little-endian binary data. */
class Bytes {
  private data: number[] = [];
  u8(...v: number[]) {
    this.data.push(...v.map(n => n & 0xff));
    return this;
  }
  u16(...v: number[]) {
    v.forEach(n => this.u8(n, n >> 8));
    return this;
  }
  u32(...v: number[]) {
    v.forEach(n => this.u8(n, n >> 8, n >> 16, n >> 24));
    return this;
  }
  skip(count: number) {
    return this.raw(new Uint8Array(count));
  }
  text(value: string) {
    const encoded = new TextEncoder().encode(value);
    return this.u16(encoded.length).raw(encoded);
  }
  raw(bytes: Iterable<number>) {
    for (const byte of bytes) this.data.push(byte);
    return this;
  }
  get length() {
    return this.data.length;
  }
  get bytes() {
    return this.data;
  }
}

export interface FileOptions {
  width: number;
  height: number;
  colorDepth?: 32 | 16 | 8;
  transparentIndex?: number;
  magic?: number;
  frames: { duration?: number; chunks: Bytes[]; oldCountOnly?: boolean }[];
}

function chunk(type: number, body: Bytes) {
  return new Bytes()
    .u32(body.length + 6)
    .u16(type)
    .raw(body.bytes);
}

export const layer = (
  name: string,
  o: { visible?: boolean; opacity?: number; tileset?: number } = {}
) => {
  const body = new Bytes()
    .u16(
      o.visible === false ? 0 : 1,
      o.tileset === undefined ? 0 : 2,
      0,
      0,
      0,
      0
    )
    .u8(o.opacity ?? 255)
    .skip(3)
    .text(name);
  if (o.tileset !== undefined) body.u32(o.tileset);
  return chunk(0x2004, body);
};

const celHeader = (
  layerIndex: number,
  x: number,
  y: number,
  opacity: number,
  type: number
) => new Bytes().u16(layerIndex, x, y).u8(opacity).u16(type, 0).skip(5);

/** A compressed image cel. `pixels` is raw data in the file's colour depth. */
export const cel = (
  layerIndex: number,
  w: number,
  h: number,
  pixels: Iterable<number>,
  o: { x?: number; y?: number; opacity?: number } = {}
) =>
  chunk(
    0x2005,
    celHeader(layerIndex, o.x ?? 0, o.y ?? 0, o.opacity ?? 255, 2)
      .u16(w, h)
      .raw(deflate(Uint8Array.from(pixels)))
  );

export const linkedCel = (layerIndex: number, frame: number) =>
  chunk(0x2005, celHeader(layerIndex, 0, 0, 255, 1).u16(frame));

export const tilemapCel = (layerIndex: number) =>
  chunk(
    0x2005,
    celHeader(layerIndex, 0, 0, 255, 3)
      .u16(1, 1, 32)
      .u32(0x1fffffff, 0x20000000, 0x40000000, 0x80000000)
      .skip(10)
      .raw(deflate(new Uint8Array(4)))
  );

export const tags = (
  ...list: {
    name: string;
    from: number;
    to: number;
    direction?: number;
    repeat?: number;
  }[]
) => {
  const body = new Bytes().u16(list.length).skip(8);
  list.forEach(t =>
    body
      .u16(t.from, t.to)
      .u8(t.direction ?? 0)
      .u16(t.repeat ?? 0)
      .skip(10)
      .text(t.name)
  );
  return chunk(0x2018, body);
};

export const palette = (
  first: number,
  colors: { rgba: number[]; name?: string }[]
) => {
  const body = new Bytes()
    .u32(colors.length, first, first + colors.length - 1)
    .skip(8);
  colors.forEach(c => {
    body.u16(c.name ? 1 : 0).u8(...c.rgba);
    if (c.name) body.text(c.name);
  });
  return chunk(0x2019, body);
};

export const oldPalette = (rgb: number[][]) =>
  chunk(
    0x0004,
    rgb.reduce((body, c) => body.u8(...c), new Bytes().u16(1).u8(0, rgb.length))
  );

export const tileset = (
  name: string,
  tileWidth: number,
  tileHeight: number,
  tiles: Iterable<number>[],
  baseIndex = 1
) => {
  const all = new Bytes();
  tiles.forEach(t => all.raw(t));
  const packed = deflate(Uint8Array.from(all.bytes));
  return chunk(
    0x2023,
    new Bytes()
      .u32(0, 2, tiles.length)
      .u16(tileWidth, tileHeight, baseIndex)
      .skip(14)
      .text(name)
      .u32(packed.length)
      .raw(packed)
  );
};

/** A tileset stored in another file: no pixels here. */
export const externalTileset = (name: string) =>
  chunk(
    0x2023,
    new Bytes().u32(0, 1, 1).u16(1, 1, 1).skip(14).text(name).u32(7, 8)
  );

export const unknownChunk = () => chunk(0x2020, new Bytes().u8(1, 2, 3, 4));

export function asepriteFile(o: FileOptions): Uint8Array {
  const body = new Bytes();
  o.frames.forEach(frame => {
    const chunks = new Bytes();
    frame.chunks.forEach(c => chunks.raw(c.bytes));
    body
      .u32(chunks.length + 16)
      .u16(0xf1fa, frame.chunks.length, frame.duration ?? 100)
      .skip(2)
      .u32(frame.oldCountOnly ? 0 : frame.chunks.length)
      .raw(chunks.bytes);
  });
  const header = new Bytes()
    .u32(body.length + 128)
    .u16(o.magic ?? 0xa5e0, o.frames.length, o.width, o.height)
    .u16(o.colorDepth ?? 32)
    .u32(1)
    .u16(100)
    .skip(8)
    .u8(o.transparentIndex ?? 0)
    .skip(3)
    .u16(256)
    .u8(1, 1)
    .u16(0, 0, 16, 16)
    .skip(84);
  return Uint8Array.from(header.raw(body.bytes).bytes);
}

/** Serves the file from memory and returns a URL for the engine's loaders. */
export function asepriteUrl(o: FileOptions): string {
  return URL.createObjectURL(new Blob([asepriteFile(o) as BlobPart]));
}
