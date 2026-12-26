import { Vector, GlobalContext } from '@engine/core';
import { AssetsMap } from '@engine/loaders';
import { DynamicBody } from '@engine/physics';
import HighResText from './HighResText';
import { getTagSize } from './tagSize';
import { Layout3Slice, stretch } from '@gui';

export default class Tag extends DynamicBody {
  private slice: Layout3Slice;
  private _initialDepth: number | undefined;

  constructor(
    initialPosition: Vector,
    public readonly text: string,
    public readonly tagType: 'html' | 'css' = 'html'
  ) {
    super(initialPosition);
    const assets = GlobalContext.get<AssetsMap>('assets');
    const tilemap = assets['Paper'].tilemaps['Paper'];

    const { width, height, fontSize, margin } = getTagSize(text);
    const ts = new HighResText(text, {
      fontSize,
      fontFamily: '"Source Code Pro", monospace',
      fontWeight: '700',
      color: '#000000',
    });

    const [left, center, right] = [1, 2, 3].map(id => {
      const paper = tilemap.get(id);
      return paper && stretch(paper, height);
    });
    this.slice = new Layout3Slice(width, left, center, right);

    this.addChild(this.slice);

    ts.position = new Vector(margin, margin);

    this.addChild(ts);

    // Never changes, and physics needs it all the time
    this.setColliderDimensions(this.dimensions);
  }

  setHighlight(highlight: boolean): void {
    this.slice.fillColor = highlight ? '#ffffff' : undefined;
    this.slice.opacity = highlight ? 0.8 : 1;

    if (this._initialDepth === undefined) {
      this._initialDepth = this.depth;
    }

    this.depth = highlight ? this._initialDepth + 5 : this._initialDepth;
  }

  override get width() {
    return this.slice.width;
  }

  override get height() {
    return this.slice.height;
  }
}
