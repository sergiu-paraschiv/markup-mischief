import { Vector } from '@engine/core';
import { crop, cut, enlarge, getTile } from '../art/sheets';
import { getControlScale } from '../scale';
import ArtButton from './ArtButton';

export interface ArrowButtonOptions {
  /** What screen readers say. By default "Previous" or "Next". */
  label?: string;
  onClick?: () => void;
}

/** A big arrow to turn a page */
export default class ArrowButton extends ArtButton {
  constructor(
    position: Vector,
    direction: 'left' | 'right',
    { label, onClick }: ArrowButtonOptions = {}
  ) {
    const isLeft = direction === 'left';
    const picture = isLeft
      ? crop(getTile('buttons', 39), 5, 2, 8, 12)
      : cut(722, 13, 8, 12);
    super(
      position,
      enlarge(picture, getControlScale()),
      label ?? (isLeft ? 'Previous' : 'Next')
    );
    this.action = onClick;
  }

  public override setDisabled(isDisabled: boolean): void {
    super.setDisabled(isDisabled);
    this.opacity = isDisabled ? 0.4 : 1;
  }
}
