import { Vector, GlobalContext } from '@engine/core';
import { AssetsMap, Texture } from '@engine/loaders';
import { StaticBody } from '@engine/physics';
import { crop, Layout3Slice } from '@gui';

/** Beams are thicker, and have metal at both ends */
export type PlatformLook = 'planks' | 'beam';

/** Only the picture. Its middle is where one stands. */
export function createPlatformPicture(
  width: number,
  look: PlatformLook
): Layout3Slice {
  const assets = GlobalContext.get<AssetsMap>('assets');
  const tilemap = assets['Pirate Ship'].tilemaps['Platforms'];
  if (look === 'planks') {
    const picture = new Layout3Slice(
      width,
      tilemap.get(51),
      tilemap.get(52),
      tilemap.get(50)
    );
    picture.position = new Vector(0, -2);
    return picture;
  }
  const [middle, ends] = [61, 62].map(id => tilemap.get(id) ?? Texture.empty());
  const [end, height] = [8, 12];
  const picture = new Layout3Slice(
    width,
    crop(ends, 0, 0, end, height),
    crop(middle, 0, 0, middle.width, height),
    crop(ends, ends.width - end, 0, end, height)
  );
  picture.position = new Vector(0, -1);
  return picture;
}

export default class Platform extends StaticBody {
  private readonly gfx: Layout3Slice;

  constructor(
    position: Vector,
    private readonly _size: Vector,
    look: PlatformLook = 'planks'
  ) {
    super(position);

    this.gfx = createPlatformPicture(this.width, look);
    this.addChild(this.gfx);

    // Never changes, and physics needs it all the time
    this.setColliderDimensions(this.dimensions);
  }

  override get width() {
    return this._size?.width || 0;
  }

  override get height() {
    return this._size?.height || 0;
  }
}
