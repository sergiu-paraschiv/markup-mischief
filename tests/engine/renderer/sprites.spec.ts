import { describe, expect, it } from 'vitest';
import { Vector } from '@engine/core';
import {
  AnimatedSprite,
  AnimationDirection,
  AnimationRepeat,
  CanvasItem,
  ClipMask,
  Node2D,
  Sprite,
} from '@engine/elements';
import { Texture } from '@engine/loaders';
import { canvasFrom, pixelAt, solid, textureFrom } from '@tests/helpers/pixels';
import { Stage } from '@tests/helpers/stage';

const v = (x: number, y: number) => new Vector(x, y);

/** An animated sprite with one frame: the only kind that can be flipped. */
const still = (texture: Texture, position?: Vector) =>
  new AnimatedSprite(
    {
      duration: 100,
      frames: [{ texture, duration: 100 }],
      direction: AnimationDirection.Forward,
      repeat: AnimationRepeat.Default,
      repeatTimes: 0,
    },
    position
  );

const ARROW = ['RG.', 'B..'];

describe('Drawing sprites', () => {
  it('draws a texture at its position and nothing else', () => {
    const stage = new Stage(6, 4);
    stage.scene.addChild(new Sprite(textureFrom(ARROW), v(2, 1)));
    expect(stage.render().pixels()).toEqual([
      '......',
      '..RG..',
      '..B...',
      '......',
    ]);
  });

  it('snaps fractional positions down to whole pixels', () => {
    const stage = new Stage(4, 1);
    const sprite = new Sprite(solid('R', 1, 1), v(1.99, 0.5));
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['.R..']);
    sprite.position = v(-0.5, 0);
    expect(stage.render().pixels()).toEqual(['....']);
  });

  it('clears the previous frame', () => {
    const stage = new Stage(4, 1);
    const sprite = new Sprite(solid('R', 1, 1));
    stage.scene.addChild(sprite);
    stage.render();
    sprite.position = v(3, 0);
    expect(stage.render().pixels()).toEqual(['...R']);
  });

  it('crops at the edge of the canvas', () => {
    const stage = new Stage(3, 2);
    stage.scene.addChild(new Sprite(textureFrom(['RG', 'BW']), v(-1, 1)));
    expect(stage.render().pixels()).toEqual(['...', 'G..']);
  });

  it('adds up positions and translations of parents', () => {
    const stage = new Stage(6, 1);
    const sprite = new Sprite(solid('R', 1, 1), v(1, 0));
    const parent = new Node2D(v(1, 0), [sprite]);
    parent.translation = v(1, 0);
    sprite.translation = v(1, 0);
    stage.scene.addChild(new Node2D(v(1, 0), [parent]));
    expect(stage.render().pixels()).toEqual(['.....R']);
  });

  it('scales to whole blocks of pixels', () => {
    const stage = new Stage(7, 5);
    const sprite = new Sprite(textureFrom(ARROW), v(1, 1));
    sprite.scale = v(2, 2);
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual([
      '.......',
      '.RRGG..',
      '.RRGG..',
      '.BB....',
      '.BB....',
    ]);
  });

  it('stays sharp when scaled', () => {
    // Resizing a canvas resets its context, which turns smoothing back on.

    const stage = new Stage(4, 1);
    const sprite = new Sprite(textureFrom(['RB']));
    sprite.scale = v(2, 1);
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['RRBB']);
  });

  it('calls draw() of custom items with the real context', () => {
    class Box extends CanvasItem {
      override draw(context: CanvasRenderingContext2D) {
        context.fillStyle = '#ff0000';
        context.fillRect(1, 0, 2, 1);
      }
    }
    const stage = new Stage(4, 1);
    stage.scene.addChild(new Box());
    expect(stage.render().pixels()).toEqual(['.RR.']);
  });

  it('draws nothing for an animation without frames', () => {
    const stage = new Stage(2, 1);
    stage.scene.addChild(AnimatedSprite.empty());
    expect(stage.render().pixels()).toEqual(['..']);
  });
});

describe('Order and visibility', () => {
  it('draws greater depths on top, whatever the insertion order', () => {
    const stage = new Stage(3, 1);
    stage.scene.addChild(new Sprite(solid('R', 2, 1)), 10);
    stage.scene.addChild(new Sprite(solid('B', 3, 1)), 1);
    expect(stage.render().pixels()).toEqual(['RRB']);
  });

  it('draws later siblings on top at equal depth', () => {
    const stage = new Stage(2, 1);
    stage.scene.addChild(new Sprite(solid('R', 2, 1)));
    stage.scene.addChild(new Sprite(solid('G', 1, 1)));
    expect(stage.render().pixels()).toEqual(['GR']);
  });

  it('leaves out hidden elements and everything inside them', () => {
    const stage = new Stage(3, 1);
    const group = new Node2D(v(0, 0), [new Sprite(solid('R', 1, 1))]);
    stage.scene.addChild(group);
    stage.scene.addChild(new Sprite(solid('G', 1, 1), v(2, 0)));
    group.isVisible = false;
    expect(stage.render().pixels()).toEqual(['..G']);
    group.isVisible = true;
    expect(stage.render().pixels()).toEqual(['R.G']);
  });
});

describe('Flipping', () => {
  it.each([
    [false, false, ['RG.', 'B..']],
    [true, false, ['.GR', '..B']],
    [false, true, ['B..', 'RG.']],
    [true, true, ['..B', '.GR']],
  ])('flipH=%s flipV=%s mirrors in place', (flipH, flipV, expected) => {
    const stage = new Stage(3, 2);
    const sprite = still(textureFrom(ARROW));
    sprite.flipH = flipH;
    sprite.flipV = flipV;
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(expected);
  });

  it('flips a scaled sprite inside its own bounds', () => {
    const stage = new Stage(7, 2);
    const sprite = still(textureFrom(['RG.']), v(1, 0));
    sprite.scale = v(2, 2);
    sprite.flipH = true;
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['...GGRR', '...GGRR']);
  });
});

describe('Opacity and fill colour', () => {
  it('blends with what is below', () => {
    const stage = new Stage(1, 1);
    stage.scene.addChild(new Sprite(solid('K', 1, 1)));
    const white = new Sprite(solid('W', 1, 1));
    white.opacity = 0.5;
    stage.scene.addChild(white);
    const [r, g, b, a] = pixelAt(stage.render().canvas, 0, 0);
    expect(a).toBe(255);
    [r, g, b].forEach(c => expect(Math.abs(c - 128)).toBeLessThanOrEqual(1));
  });

  it('multiplies opacity down the tree', () => {
    const stage = new Stage(1, 1);
    const sprite = new Sprite(solid('W', 1, 1));
    sprite.opacity = 0.5;
    const parent = new Node2D(v(0, 0), [sprite]);
    parent.opacity = 0.5;
    stage.scene.addChild(parent);
    const alpha = pixelAt(stage.render().canvas, 0, 0)[3];
    expect(Math.abs(alpha - 64)).toBeLessThanOrEqual(1);
  });

  it('does not leak opacity into the next sprite', () => {
    const stage = new Stage(2, 1);
    const faint = new Sprite(solid('R', 1, 1));
    faint.opacity = 0.1;
    stage.scene.addChild(faint);
    stage.scene.addChild(new Sprite(solid('G', 1, 1), v(1, 0)));
    expect(stage.render().pixels(1, 0, 1, 1)).toEqual(['G']);
  });

  it('replaces the colour entirely, even with a see-through one', () => {
    const stage = new Stage(1, 1);
    const sprite = new Sprite(solid('R', 1, 1));
    sprite.fillColor = 'rgba(255, 255, 0, 0.5)';
    stage.scene.addChild(sprite);
    const [r, g, b, a] = pixelAt(stage.render().canvas, 0, 0);
    expect([r, g, b]).toEqual([255, 255, 0]);
    expect(Math.abs(a - 128)).toBeLessThanOrEqual(1);
  });

  it('recolours visible pixels only, inheriting from the parent', () => {
    const stage = new Stage(3, 2);
    const sprite = new Sprite(textureFrom(ARROW));
    const parent = new Node2D(v(0, 0), [sprite]);
    parent.fillColor = '#ffff00';
    stage.scene.addChild(parent);
    expect(stage.render().pixels()).toEqual(['YY.', 'Y..']);
    sprite.fillColor = '#00ffff';
    expect(stage.render().pixels()).toEqual(['CC.', 'C..']);
    sprite.fillColor = undefined;
    parent.fillColor = undefined;
    expect(stage.render().pixels()).toEqual(ARROW);
  });
});

describe('Rectangle clipping', () => {
  const clipped = (clipRegion: ClipMask | ClipMask[], flipH = false) => {
    const stage = new Stage(6, 3);
    const sprite = still(textureFrom(['RGBW', 'RGBW']), v(1, 1));
    sprite.clipRegion = clipRegion;
    sprite.flipH = flipH;
    stage.scene.addChild(sprite);
    return stage.render().pixels();
  };

  it('keeps only the region, relative to the sprite', () => {
    expect(clipped({ x: 1, y: 0, width: 2, height: 1 })).toEqual([
      '......',
      '..GB..',
      '......',
    ]);
  });

  it('keeps the union of several regions', () => {
    expect(
      clipped([
        { x: 0, y: 0, width: 1, height: 2 },
        { x: 3, y: 1, width: 1, height: 1 },
      ])
    ).toEqual(['......', '.R....', '.R..W.']);
  });

  it('clips after flipping', () => {
    expect(clipped({ x: 0, y: 0, width: 2, height: 2 }, true)).toEqual([
      '......',
      '.WB...',
      '.WB...',
    ]);
  });

  it('works together with fill, opacity and scale', () => {
    const stage = new Stage(4, 2);
    const sprite = new Sprite(textureFrom(['RG']));
    sprite.clipRegion = { x: 0, y: 0, width: 1, height: 1 };
    sprite.fillColor = '#0000ff';
    sprite.scale = v(2, 2);
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['BB..', 'BB..']);
    sprite.opacity = 0.5;
    const [, , blue, alpha] = pixelAt(stage.render().canvas, 0, 0);
    expect(blue).toBe(255);
    expect(Math.abs(alpha - 128)).toBeLessThanOrEqual(1);
  });

  it('flips vertically inside a clip region', () => {
    const stage = new Stage(1, 2);
    const sprite = still(textureFrom(['R', 'G']));
    sprite.flipV = true;
    sprite.clipRegion = { x: 0, y: 0, width: 1, height: 2 };
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['G', 'R']);
  });
});

describe('Clipping by another item (the character outline behind tags)', () => {
  const masked = (extra: Partial<AnimatedSprite> = {}) => {
    const stage = new Stage(6, 2);
    const sprite = still(textureFrom(['RGBW', 'RGBW']), v(1, 0));
    // A mask with a hole, covering canvas x = 2..4
    const mask = new Sprite(textureFrom(['KKK', 'K.K']), v(2, 0));
    sprite.clipRegion = [{ item: mask, position: v(2, 0) }];
    Object.assign(sprite, extra);
    stage.scene.addChild(sprite);
    return stage;
  };

  it('keeps the pixels where the mask is opaque', () => {
    expect(masked().render().pixels()).toEqual(['..GBW.', '..G.W.']);
  });

  it('works when flipped, filled and faded', () => {
    expect(masked({ flipH: true }).render().pixels()).toEqual([
      '..BGR.',
      '..B.R.',
    ]);
    expect(masked({ fillColor: '#ffff00' }).render().pixels()).toEqual([
      '..YYY.',
      '..Y.Y.',
    ]);
    const faded = masked({ opacity: 0.5 }).render();
    expect(Math.abs(pixelAt(faded.canvas, 2, 0)[3] - 128)).toBeLessThanOrEqual(
      1
    );
    expect(pixelAt(faded.canvas, 3, 1)[3]).toBe(0);
  });

  it('snaps to whole pixels before masking', () => {
    const between = masked({ position: v(1.6, 0) });
    expect(between.render().pixels()).toEqual(['..GBW.', '..G.W.']);
  });

  it('joins several masks and draws mask children', () => {
    const stage = new Stage(4, 1);
    const sprite = new Sprite(textureFrom(['RGBW']));
    const group = new Node2D(v(3, 0), [new Sprite(solid('K', 1, 1))]);
    sprite.clipRegion = [
      { item: new Sprite(solid('K', 1, 1)), position: v(0, 0) },
      { item: group, position: v(3, 0) },
    ];
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['R..W']);
  });

  it('shows nothing through a hidden mask', () => {
    const stage = new Stage(2, 1);
    const sprite = new Sprite(solid('R', 2, 1));
    const mask = new Sprite(solid('K', 2, 1));
    mask.isVisible = false;
    sprite.clipRegion = { item: mask, position: v(0, 0) };
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['..']);
  });

  it('places a rectangle next to a mask relative to the sprite', () => {
    const stage = new Stage(6, 1);
    const sprite = new Sprite(solid('R', 2, 1), v(4, 0));
    sprite.clipRegion = [
      { item: new Sprite(solid('K', 6, 1)), position: v(0, 0) },
      { x: 0, y: 0, width: 2, height: 1 }, // the whole sprite
    ];
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['....RR']);
  });

  it('draws nested mask content once', () => {
    // Every level lists all its descendants and then recurses into them again.

    let draws = 0;
    class Counter extends CanvasItem {
      override draw() {
        draws += 1;
      }
    }
    const mask = new Node2D(v(0, 0), [
      new Node2D(v(0, 0), [new Node2D(v(0, 0), [new Counter()])]),
    ]);
    const stage = new Stage(1, 1);
    const sprite = new Sprite(solid('R', 1, 1));
    sprite.clipRegion = { item: mask, position: v(0, 0) };
    stage.scene.addChild(sprite);
    stage.render();
    expect(draws).toBe(1);
  });

  it('draws nothing for an empty texture with a fill colour', () => {
    const stage = new Stage(1, 1);
    const sprite = new Sprite();
    sprite.fillColor = '#ff0000';
    stage.scene.addChild(sprite);
    expect(stage.render().pixels()).toEqual(['.']);
  });
});

describe('Test helpers', () => {
  it('round-trip pixels exactly', () => {
    const rows = ['RGBW', 'KYMC', '....'];
    expect(textureFrom(rows).width).toBe(4);
    expect(new Stage(4, 3).render().pixels()).toEqual(['....', '....', '....']);
    expect(canvasFrom(rows).height).toBe(3);
  });
});
