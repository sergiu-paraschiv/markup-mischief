/**
 * npm run test:old takes away what Safari 14 and other browsers of late 2020
 * do not have. Must be imported before anything else: see tests/setup.ts.
 */
export const isOldBrowser = import.meta.env['OLD_BROWSER'] as boolean;

/** For the tests themselves, which compare images in every mode. */
export const { OffscreenCanvas, createImageBitmap, structuredClone } =
  globalThis;

const MISSING_GLOBALS = [
  'OffscreenCanvas',
  'OffscreenCanvasRenderingContext2D',
  'createImageBitmap',
  'ImageBitmap',
  'ImageBitmapRenderingContext',
  'WeakRef',
  'FinalizationRegistry',
  'CompressionStream',
  'DecompressionStream',
  'EyeDropper',
  'Highlight',
  'Navigation',
  'navigation',
  'cookieStore',
  'reportError',
  'requestIdleCallback',
  'cancelIdleCallback',
  'scheduler',
  'structuredClone',
  'trustedTypes',
];

const MISSING_METHODS: [name: string, owner: object, methods: string[]][] = [
  [
    'Array.prototype',
    Array.prototype,
    'at findLast findLastIndex toReversed toSorted toSpliced with'.split(' '),
  ],
  [
    'TypedArray.prototype',
    Object.getPrototypeOf(Uint8Array.prototype) as object,
    'at findLast findLastIndex toReversed toSorted with'.split(' '),
  ],
  [
    'String.prototype',
    String.prototype,
    ['at', 'replaceAll', 'isWellFormed', 'toWellFormed'],
  ],
  ['Object', Object, ['hasOwn', 'groupBy']],
  ['Array', Array, ['fromAsync']],
  ['Promise', Promise, ['any', 'try', 'withResolvers']],
  ['Crypto.prototype', Crypto.prototype, ['randomUUID']],
  ['AbortSignal', AbortSignal, ['any', 'timeout', 'abort']],
  ['DataView.prototype', DataView.prototype, ['getBigInt64', 'getBigUint64']],
  [
    'Element.prototype',
    Element.prototype,
    ['checkVisibility', 'setHTMLUnsafe', 'moveBefore'],
  ],
  ['HTMLFormElement.prototype', HTMLFormElement.prototype, ['requestSubmit']],
  [
    'CanvasRenderingContext2D.prototype',
    CanvasRenderingContext2D.prototype,
    ['roundRect', 'reset', 'createConicGradient'],
  ],
];

/** The game and its libraries, not the tests, Vitest or the browser */
const GAME_CODE =
  /\/src\/(app|debugger|editor|engine|game|gui)|\/deps\/(?!.*vitest)/;

if (isOldBrowser) {
  // Safari 14 smears one column over the whole area instead
  const { drawImage } = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.drawImage = function (
    this: CanvasRenderingContext2D,
    ...args: unknown[]
  ) {
    const [width, height] = args.slice(-2) as number[];
    if (
      args[0] instanceof HTMLCanvasElement &&
      args.length > 3 &&
      (width < 0 || height < 0)
    ) {
      throw new Error('Safari 14 cannot draw a canvas at a negative size');
    }
    Reflect.apply(drawImage, this, args);
  };

  for (const name of MISSING_GLOBALS) {
    Reflect.deleteProperty(globalThis, name);
  }

  // Vitest itself needs these, so only calls by the game fail
  for (const [ownerName, owner, methods] of MISSING_METHODS) {
    for (const method of methods) {
      const original = Reflect.get(owner, method) as
        | ((...args: unknown[]) => unknown)
        | undefined;
      if (!original) continue;
      Object.defineProperty(owner, method, {
        configurable: true,
        writable: true,
        value(this: unknown, ...args: unknown[]) {
          const caller = new Error().stack?.split('\n')[2] ?? '';
          if (GAME_CODE.test(caller)) {
            throw new TypeError(`${ownerName}.${method} is not a function`);
          }
          return original.apply(this, args);
        },
      });
    }
  }
}
