import { Aseprite, TileMap, Texture } from '@engine/loaders';
import { Animation } from '@engine/elements';

export type AssetsInfo = Record<
  string,
  {
    path: string;
    tileCrop?: {
      width: number;
      height: number;
    };
    /** Layers to load as pictures, because they are not tilemaps */
    layers?: string[];
  }
>;
export type AssetsMap = Record<
  string,
  {
    animations: Record<string, Animation>;
    tilemaps: Record<string, TileMap>;
    /** By the names of their layers */
    pictures?: Record<string, Texture>;
  }
>;

export type CharsInfo = Record<
  string,
  {
    path: string;
    map: Record<string, number>;
  }
>;
export type CharsMap = Record<string, Record<string, Texture | undefined>>;

export enum Char {
  UNKNOWN = '__unknown__',
}

export interface LoadingProgress {
  current: number;
  total: number;
  percentage: number;
  currentFile: string;
}

export type ProgressCallback = (progress: LoadingProgress) => void;

export default class AssetsLoader {
  public assets: AssetsMap = {};
  public chars: CharsMap = {};

  async init(
    assetsInfo: AssetsInfo,
    charsInfo?: CharsInfo,
    onProgress?: ProgressCallback
  ) {
    const totalAssets = Object.keys(assetsInfo).length;
    const totalChars = charsInfo ? Object.keys(charsInfo).length : 0;
    const totalFiles = totalAssets + totalChars;
    let currentFile = 0;

    for (const fileName in assetsInfo) {
      const assetInfo = assetsInfo[fileName];

      currentFile++;
      onProgress?.({
        current: currentFile,
        total: totalFiles,
        percentage: (currentFile / totalFiles) * 100,
        currentFile: fileName,
      });

      const aseprite = await Aseprite.load(assetInfo.path);
      aseprite.ignoreLayers(['Grid']);

      this.assets[fileName] = {
        tilemaps: {},
        animations: {},
      };

      for (const tilemapName of aseprite.getTilemapNames()) {
        this.assets[fileName].tilemaps[tilemapName] =
          await aseprite.getTilemap(tilemapName);
      }

      for (const animationName of aseprite.getAnimationNames()) {
        this.assets[fileName].animations[animationName] =
          await aseprite.getAnimation(animationName);
      }

      if (assetInfo.layers) {
        const pictures: Record<string, Texture> = {};
        for (const layerName of assetInfo.layers) {
          pictures[layerName] = await aseprite.getLayerPicture(layerName);
        }
        this.assets[fileName].pictures = pictures;
      }
    }

    if (charsInfo) {
      for (const fileName in charsInfo) {
        const filePath = charsInfo[fileName].path;

        currentFile++;
        onProgress?.({
          current: currentFile,
          total: totalFiles,
          percentage: (currentFile / totalFiles) * 100,
          currentFile: fileName,
        });

        const aseprite = await Aseprite.load(filePath);
        aseprite.ignoreLayers(['Grid']);

        const tilemap = await aseprite.getTilemap(fileName);

        this.chars[fileName] = {};
        for (const charKey in charsInfo[fileName].map) {
          this.chars[fileName][charKey] = tilemap.get(
            charsInfo[fileName].map[charKey]
          );
        }

        this.chars[fileName][Char.UNKNOWN] = tilemap.get(
          charsInfo[fileName].map[Char.UNKNOWN]
        );
      }
    }
  }
}
