import { inflate } from 'pako';
import { AnimationFrame } from '@engine/elements';
import { createCanvas, createImage } from '@engine/utils';
import Texture from '../Texture';
import AsepriteCache from './AsepriteCache';
import AsepriteLoader from './AsepriteLoader';
import {
  CelChunkLinkedFrame,
  LINKED_FRAME_CEL_TYPE,
  LAYER_CHUNK,
  LayerChunk,
  CEL_CHUNK,
  CelChunk,
  COMPRESSED_IMAGE_CEL_TYPE,
  CelChunkCompressedImage,
} from './AsepriteParser';
import ColorPalletteLoader from './ColorPalletteLoader';

export default class FrameLoader {
  private frameCache = new AsepriteCache<AnimationFrame>();
  private collorPalletteLoader: ColorPalletteLoader;

  constructor(private loader: AsepriteLoader) {
    this.collorPalletteLoader = new ColorPalletteLoader(loader);
  }

  /** @param onlyLayer Leaves out all other layers */
  async getFrame(
    frameIndex: number,
    onlyLayer?: string
  ): Promise<AnimationFrame> {
    const key = `${frameIndex}:${onlyLayer ?? ''}`;
    return this.frameCache.get(key, async () => {
      if (!this.loader.data) {
        throw new Error('Aseprite file not loaded!');
      }

      const frameData = this.loader.data.frames[frameIndex];

      const { width, height } = this.loader.data.header;
      const { context } = createCanvas(width, height);
      const colorPallette = this.collorPalletteLoader.getColorPallette(0);

      const layers = this.loader.findFrameChunks<LayerChunk>(0, LAYER_CHUNK);
      const celChunks = this.loader.findFrameChunks<CelChunk>(
        frameIndex,
        CEL_CHUNK
      );

      for (const listedCelChunk of celChunks) {
        const celChunk = this.followLink(listedCelChunk);
        if (celChunk?.cellType === COMPRESSED_IMAGE_CEL_TYPE) {
          const layer = layers[celChunk.layerIndex];
          const name = layer.name.value;
          const isWanted = onlyLayer
            ? name === onlyLayer
            : (layer.flags & 0x1) === 1 &&
              !this.loader.ignoredLayerNames.includes(name);
          if (isWanted) {
            const compressedImageCelChunk =
              celChunk.data as unknown as CelChunkCompressedImage;
            const compressedData = compressedImageCelChunk.rawCompressed;
            const decompressedData = inflate(new Uint8Array(compressedData));
            const rgbaData = colorPallette.rawDataToRGBA(
              decompressedData,
              this.loader.data.header.colorDepth,
              this.loader.data.header.transparentIndex
            );
            const imageData = new ImageData(
              new Uint8ClampedArray(rgbaData),
              compressedImageCelChunk.w,
              compressedImageCelChunk.h
            );
            const image = await createImage(imageData);

            context.save();
            context.globalAlpha =
              ((celChunk.opacity / 255) * (layer?.opacity ?? 255)) / 255;
            context.drawImage(image, celChunk.x, celChunk.y);
            context.restore();
          }
        }
      }

      const imageData = context.getImageData(0, 0, width, height);
      const image = await createImage(imageData);

      return {
        texture: Texture.fromImage(image),
        duration: frameData.header.frameDuration,
      };
    });
  }

  /** A linked cel shows the cel of the same layer in another frame */
  private followLink(celChunk: CelChunk): CelChunk | undefined {
    if (celChunk.cellType !== LINKED_FRAME_CEL_TYPE) {
      return celChunk;
    }

    const { linkedFrame } = celChunk.data as unknown as CelChunkLinkedFrame;
    const linked = this.loader
      .findFrameChunks<CelChunk>(linkedFrame, CEL_CHUNK)
      .find(({ layerIndex }) => layerIndex === celChunk.layerIndex);
    return linked && this.followLink(linked);
  }

  async getFrames(startIndex: number, endIndex: number) {
    const frames: AnimationFrame[] = [];

    for (let i = startIndex; i <= endIndex; i++) {
      frames.push(await this.getFrame(i));
    }

    return frames;
  }
}
