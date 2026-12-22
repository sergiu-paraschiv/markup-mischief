import { GlobalContext, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import Sprite from './Sprite';
import AnimatedSprite from './AnimatedSprite';
import {
  AsepriteTextureMeta,
  AsepriteTextureMetaData,
  AsepriteAnimationMeta,
  AsepriteAnimationMetaData,
} from '@engine/loaders';

export enum SpriteMashItemType {
  Static = 'static',
  Animated = 'animated',
}

type SpriteMashItem =
  | {
      type: SpriteMashItemType.Static;
      position: { x: number; y: number };
      texture: AsepriteTextureMetaData;
    }
  | {
      type: SpriteMashItemType.Animated;
      position: { x: number; y: number };
      animation: AsepriteAnimationMetaData;
      animationSpeed?: number;
    };

export interface SpriteMashData {
  numLayers: number;
  layers: SpriteMashItem[][];
}

/** Sprites that never change, drawn as one picture */
class MergedSprites extends Node2D {
  private readonly bounds: Vector;

  constructor(
    private readonly key: string,
    sprites: Sprite[]
  ) {
    super(undefined, sprites);
    this.cacheable = true;
    this.bounds = new Vector(
      Math.max(...sprites.map(s => s.ownPosition.x + s.width)),
      Math.max(...sprites.map(s => s.ownPosition.y + s.height))
    );
  }

  override get cacheKey() {
    return this.key;
  }

  override get width() {
    return this.bounds.x;
  }

  override get height() {
    return this.bounds.y;
  }
}

export default class SpriteMash extends Node2D {
  constructor(private _numLayers: number) {
    super();

    for (let i = 0; i < _numLayers; i += 1) {
      this.addChild(new Node2D());
    }
  }

  getLayer(index: number) {
    return this.children[index];
  }

  get numLayers() {
    return this._numLayers;
  }

  override get width(): number {
    let maxRight = 0;
    const mashGlobalPos = this.position;

    for (let i = 0; i < this._numLayers; i += 1) {
      const layer = this.children[i];
      if (!layer) continue;

      for (const child of layer.children) {
        if (child instanceof Node2D) {
          // Get child's global position and convert to local position relative to SpriteMash
          const childGlobalPos = child.position;
          const localX = childGlobalPos.x - mashGlobalPos.x;
          const right = localX + child.width;
          if (right > maxRight) {
            maxRight = right;
          }
        }
      }
    }

    return maxRight;
  }

  override get height(): number {
    let maxBottom = 0;
    const mashGlobalPos = this.position;

    for (let i = 0; i < this._numLayers; i += 1) {
      const layer = this.children[i];
      if (!layer) continue;

      for (const child of layer.children) {
        if (child instanceof Node2D) {
          // Get child's global position and convert to local position relative to SpriteMash
          const childGlobalPos = child.position;
          const localY = childGlobalPos.y - mashGlobalPos.y;
          const bottom = localY + child.height;
          if (bottom > maxBottom) {
            maxBottom = bottom;
          }
        }
      }
    }

    return maxBottom;
  }

  /**
   * Draws neighbouring static sprites as one picture from now on, which is much
   * faster. Only for a mash that stays as it is: the pictures are kept under
   * `key` and do not notice changes.
   */
  mergeStaticSprites(key: string): this {
    this.children.forEach((layer, layerIndex) => {
      const items = [...layer.children];
      layer.removeAllChildren();

      let sprites: Sprite[] = [];
      const addSprites = () => {
        if (sprites.length > 0) {
          const part = `${key}:${layerIndex}:${layer.children.length}`;
          layer.addChild(new MergedSprites(part, sprites));
          sprites = [];
        }
      };
      for (const item of items) {
        const isMergeable =
          item instanceof Sprite &&
          item.ownPosition.x >= 0 &&
          item.ownPosition.y >= 0;
        if (isMergeable) {
          sprites.push(item);
        } else {
          addSprites();
          layer.addChild(item);
        }
      }
      addSprites();
    });
    return this;
  }

  toObject(): SpriteMashData {
    const data: SpriteMashData = {
      numLayers: this._numLayers,
      layers: [],
    };

    for (let i = 0; i < this._numLayers; i += 1) {
      const layerItems: SpriteMashItem[] = [];

      for (const child of this.children[i].children) {
        if (child instanceof AnimatedSprite) {
          const animationMeta = child.getMeta();
          if (animationMeta instanceof AsepriteAnimationMeta) {
            layerItems.push({
              type: SpriteMashItemType.Animated,
              position: {
                x: child.position.x,
                y: child.position.y,
              },
              animation: animationMeta.toObject(),
              animationSpeed: child.animationSpeed,
            });
          }
        } else if (child instanceof Sprite) {
          const textureMeta = child.getMeta();
          if (textureMeta instanceof AsepriteTextureMeta) {
            layerItems.push({
              type: SpriteMashItemType.Static,
              position: {
                x: child.position.x,
                y: child.position.y,
              },
              texture: textureMeta.toObject(),
            });
          }
        }
      }

      data.layers.push(layerItems);
    }

    return data;
  }

  clear(newNumLayers: number) {
    this.removeAllChildren();
    this._numLayers = newNumLayers;

    for (let i = 0; i < this._numLayers; i += 1) {
      this.addChild(new Node2D());
    }
  }

  static fromData(data: SpriteMashData) {
    const sm = new SpriteMash(data.numLayers);
    const assets = GlobalContext.get('assets');

    for (let layerIndex = 0; layerIndex < data.layers.length; layerIndex += 1) {
      const items = data.layers[layerIndex];
      for (const item of items) {
        if (item.type === SpriteMashItemType.Animated) {
          const animation =
            assets[item.animation.asset].animations[
              item.animation.animationName
            ];
          const animatedSprite = new AnimatedSprite(
            animation,
            new Vector(item.position.x, item.position.y)
          );
          animatedSprite.animationSpeed = item.animationSpeed ?? 1.0;
          animatedSprite.withMeta(
            new AsepriteAnimationMeta(
              item.animation.asset,
              item.animation.animationName
            )
          );
          sm.getLayer(layerIndex)?.addChild(animatedSprite);
        } else if (item.type === SpriteMashItemType.Static) {
          const tile = assets[item.texture.asset].tilemaps[
            item.texture.tileset
          ].get(item.texture.tileId);
          const sprite = new Sprite(
            tile,
            new Vector(item.position.x, item.position.y)
          );
          sprite.withMeta(
            new AsepriteTextureMeta(
              item.texture.asset,
              item.texture.tileset,
              item.texture.tileId
            )
          );
          sm.getLayer(layerIndex)?.addChild(sprite);
        }
      }
    }

    return sm;
  }
}
