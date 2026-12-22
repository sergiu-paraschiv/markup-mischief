import { beforeAll, describe, expect, it } from 'vitest';
import { Element, GlobalContext, Vector } from '@engine/core';
import {
  AnimatedSprite,
  isCanvasItemClipMask,
  Node2D,
  Sprite,
  SpriteMash,
  SpriteMashData,
  SpriteMashItemType,
} from '@engine/elements';
import { AsepriteAnimationMeta, AsepriteTextureMeta } from '@engine/loaders';
import { structuredClone } from '@tests/helpers/oldBrowser';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { solid } from '@tests/helpers/pixels';

const v = (x: number, y: number) => new Vector(x, y);

describe('Node2D', () => {
  it('adds up positions and translations through every ancestor', () => {
    const root = new Node2D(v(10, 20));
    const group = new Element();
    const leaf = new Node2D(v(1, 2));
    root.addChild(group);
    group.addChild(leaf);
    root.translation = v(100, 200);
    leaf.translation = v(5, 5);
    expect(leaf.ownPosition).toEqual(v(6, 7));
    expect(leaf.position).toEqual(v(116, 227));
    leaf.position = v(0, 0);
    expect(leaf.position).toEqual(v(115, 225));
  });

  it('multiplies opacity and inherits colour', () => {
    const parent = new Node2D();
    const child = new Node2D();
    parent.addChild(child);
    parent.opacity = 0.5;
    child.opacity = 0.5;
    expect(child.opacity).toBe(0.25);

    expect(child.fillColor).toBeUndefined();
    parent.fillColor = 'red';
    expect(child.fillColor).toBe('red');
    child.fillColor = 'blue';
    expect(child.fillColor).toBe('blue');
    child.fillColor = undefined;
    expect(child.fillColor).toBe('red');
  });

  it('is an empty, uncached point by default', () => {
    const node = new Node2D(undefined, [new Node2D(v(3, 4))]);
    expect(node.position).toEqual(v(0, 0));
    expect(node.size).toEqual(v(0, 0));
    expect(node.scale).toEqual(v(1, 1));
    expect(node.cacheable).toBe(false);
    expect(node.cacheKey).toBeUndefined();
    expect(node.children).toHaveLength(1);
  });

  it('tells sprite masks from rectangles', () => {
    expect(
      isCanvasItemClipMask({ item: new Node2D(), position: v(0, 0) })
    ).toBe(true);
    expect(isCanvasItemClipMask({ x: 0, y: 0, width: 1, height: 1 })).toBe(
      false
    );
  });
});

describe('Sprite', () => {
  it('has the size of its texture times its scale', () => {
    const sprite = new Sprite(solid('R', 3, 5), v(1, 1));
    expect(sprite.size).toEqual(v(3, 5));
    sprite.scale = v(2, 3);
    expect(sprite.size).toEqual(v(6, 15));
    sprite.texture = solid('G', 1, 1);
    expect(sprite.size).toEqual(v(2, 3));
  });

  it('carries metadata', () => {
    const sprite = new Sprite();
    const meta = { a: 1 };
    sprite.withMeta(meta);
    expect(sprite.getMeta()).toBe(meta);
  });
});

describe('SpriteMash', () => {
  beforeAll(() => loadGameAssets());

  const DATA: SpriteMashData = {
    numLayers: 3,
    layers: [
      [
        {
          type: SpriteMashItemType.Static,
          position: { x: 32, y: 64 },
          texture: { asset: 'Pirate Ship', tileset: 'Platforms', tileId: 51 },
        },
      ],
      [],
      [
        {
          type: SpriteMashItemType.Animated,
          position: { x: 5, y: 6 },
          animation: {
            asset: 'The Crusty Crew Crabby',
            animationName: 'Idle',
          },
          animationSpeed: 0.5,
        },
      ],
    ],
  };

  it('builds sprites from data and turns back into the same data', () => {
    const mash = SpriteMash.fromData(DATA);
    const assets = GlobalContext.get('assets');
    expect(mash.numLayers).toBe(3);

    const [sprite] = mash.getLayer(0).children as Sprite[];
    expect(sprite.texture).toBe(
      assets['Pirate Ship'].tilemaps['Platforms'].get(51)
    );
    expect(sprite.getMeta()).toBeInstanceOf(AsepriteTextureMeta);

    const [animated] = mash.getLayer(2).children as AnimatedSprite[];
    expect(animated.animation).toBe(
      assets['The Crusty Crew Crabby'].animations['Idle']
    );
    expect(animated.animationSpeed).toBe(0.5);
    expect(animated.getMeta()).toBeInstanceOf(AsepriteAnimationMeta);

    expect(mash.toObject()).toEqual(DATA);
  });

  it('defaults to normal animation speed', () => {
    const data = structuredClone(DATA);
    delete (data.layers[2][0] as { animationSpeed?: number }).animationSpeed;
    const mash = SpriteMash.fromData(data);
    expect(
      (mash.getLayer(2).children[0] as AnimatedSprite).animationSpeed
    ).toBe(1);
  });

  it('reaches to the farthest right and bottom edge of its sprites', () => {
    const mash = new SpriteMash(2);
    expect(mash.size).toEqual(v(0, 0));
    mash.position = v(1000, 1000);
    mash.getLayer(0).addChild(new Sprite(solid('R', 4, 4), v(10, 0)));
    mash.getLayer(1).addChild(new Sprite(solid('R', 2, 9), v(0, 20)));
    mash.getLayer(1).addChild(new Element());
    expect(mash.size).toEqual(v(14, 29));
  });

  it('leaves out sprites without metadata when saving', () => {
    const mash = new SpriteMash(1);
    mash.getLayer(0).addChild(new Sprite(solid('R', 1, 1)));
    expect(mash.toObject()).toEqual({ numLayers: 1, layers: [[]] });
  });

  it('can be emptied and given a new number of layers', () => {
    const mash = SpriteMash.fromData(DATA);
    mash.clear(5);
    expect(mash.numLayers).toBe(5);
    expect(mash.toObject().layers).toEqual([[], [], [], [], []]);
  });
});
