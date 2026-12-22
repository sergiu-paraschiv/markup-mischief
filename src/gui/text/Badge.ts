import { Vector } from '@engine/core';
import { Node2D, Sprite } from '@engine/elements';
import { createTexture, enlarge } from '../art/sheets';
import { createSilhouette } from '../art/silhouette';
import { getControlScale } from '../scale';
import { DeviceSettings } from '@game/settings';
import Text from './Text';

/** A short text, like a number, that is easy to see on everything */
export default class Badge extends Node2D {
  private readonly words: Text;
  private plate: Sprite | undefined;

  constructor(position: Vector, text: string) {
    super(position);
    this.words = new Text('', 1, 'caps');
    this.words.isReadAloud = false;
    this.setText(text);
  }

  public setText(text: string): void {
    const scale = getControlScale();
    const { words } = this;
    [this.plate, words].forEach(part => part && this.removeChild(part));

    words.scale = new Vector(1, 1);
    words.setText(text);
    const { width, height } = words;
    // The other font has no pixels to put an outline around
    const shape =
      DeviceSettings.getInstance().font === 'crisp'
        ? createTexture(width + 2, height + 2, context => {
            context.fillStyle = '#ffffff';
            context.fillRect(1, 0, width, height + 2);
            context.fillRect(0, 1, width + 2, height);
          })
        : createSilhouette([words], width, height);
    this.plate = new Sprite(enlarge(shape, scale));
    words.scale = new Vector(scale, scale);
    words.position = new Vector(scale, scale);
    this.addChild(this.plate);
    this.addChild(words);
  }

  override get width(): number {
    return this.plate?.width ?? 0;
  }

  override get height(): number {
    return this.plate?.height ?? 0;
  }
}
