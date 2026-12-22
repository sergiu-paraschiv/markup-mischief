import { AnyCanvas, createCanvas, createImage } from '@engine/utils';

function loadImage(
  src: string,
  onLoad: (data: ImageBitmap | AnyCanvas) => void
): void {
  const image = new Image();
  image.onload = async () => {
    const { naturalWidth: width, naturalHeight: height } = image;
    const { context } = createCanvas(width, height);
    context.drawImage(image, 0, 0);
    onLoad(await createImage(context.getImageData(0, 0, width, height)));
  };
  image.src = src;
}

export default class Texture {
  private static nextId = 0;
  public readonly id: string;

  /** Must not change once it is set: tinted copies of it are kept */
  data: CanvasImageSource = new Image();
  width = 0;
  height = 0;

  constructor() {
    this.id = `tex_${Texture.nextId++}`;
  }

  static empty() {
    return new Texture();
  }

  static load(src: string): Texture {
    const texture = new Texture();

    loadImage(src, data => {
      texture.data = data;
      texture.width = data.width;
      texture.height = data.height;
    });

    return texture;
  }

  static fromImage(image: ImageBitmap | AnyCanvas): Texture {
    const texture = new Texture();
    texture.data = image;
    texture.width = image.width;
    texture.height = image.height;
    return texture;
  }

  toCanvas(): AnyCanvas {
    const { canvas, context } = createCanvas(this.width, this.height);
    context.drawImage(this.data, 0, 0);
    return canvas;
  }
}
