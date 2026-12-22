import { Query } from '@engine/core';
import { Node2D } from '@engine/elements';

export type FocusDirection = 'up' | 'down' | 'left' | 'right';

export const ARROW_KEYS: Partial<Record<string, FocusDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

interface Target {
  element: HTMLElement;
  /** The middle */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Everything in it that the keyboard can use, with its place in the scene */
function getTargets(root: Node2D): Target[] {
  return Query.childrenByType(Node2D, root)
    .filter(node => {
      const element = node.attachedDOM;
      return (
        (element instanceof HTMLButtonElement ||
          element instanceof HTMLInputElement) &&
        !element.disabled &&
        node.isVisible
      );
    })
    .map(node => {
      const { position, globalScale } = node;
      const width = node.width * globalScale;
      const height = node.height * globalScale;
      return {
        element: node.attachedDOM!,
        x: position.x + width / 2,
        y: position.y + height / 2,
        width,
        height,
      };
    });
}

/**
 * Moves the focus to the next control in a direction, like the arrow keys of a
 * game do. Up and down go to the nearest one above or below, or else to the
 * nearest row and there to the nearest control. Left and right stay in the row,
 * or go to what is at least a bit beside it, like on a second board. In a text
 * they still move the cursor.
 * @returns Whether something in it had the focus before
 */
export function moveFocus(root: Node2D, direction: FocusDirection): boolean {
  const targets = getTargets(root);
  const current = targets.find(
    ({ element }) => element === document.activeElement
  );
  if (!current) {
    return false;
  }

  const isSideways = direction === 'left' || direction === 'right';
  if (isSideways && current.element instanceof HTMLInputElement) {
    return true;
  }
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  const isInRow = (a: Target, b: Target) =>
    Math.abs(a.y - b.y) < Math.min(a.height, b.height) / 2;

  const isBeside = ({ y, height }: Target) =>
    Math.abs(y - current.y) < (height + current.height) / 2;
  const isInColumn = ({ x, width }: Target) =>
    Math.abs(x - current.x) < (width + current.width) / 2;

  const distance = (target: Target) =>
    sign * (isSideways ? target.x - current.x : target.y - current.y);
  const possible = targets
    .filter(target => target !== current && distance(target) > 0)
    .sort((a, b) => distance(a) - distance(b));
  const isAhead = (target: Target) => isInRow(target, current) === isSideways;
  // On a second board nothing has to be in the same row
  const aside = isSideways
    ? possible
        .filter(target => isBeside(target) && !isInColumn(target))
        .sort((a, b) => Math.abs(a.y - current.y) - Math.abs(b.y - current.y))
    : [];
  const inLine = possible.filter(
    target => isAhead(target) && (isSideways || isInColumn(target))
  );
  const ahead = [inLine, possible.filter(isAhead), aside].find(
    ({ length }) => length > 0
  );
  if (!ahead) {
    return true;
  }

  const [nearest] = ahead;
  const next = isSideways
    ? nearest
    : ahead
        .filter(target => isInRow(target, nearest))
        .reduce((a, b) =>
          Math.abs(b.x - current.x) < Math.abs(a.x - current.x) ? b : a
        );
  next.element.focus();
  return true;
}
