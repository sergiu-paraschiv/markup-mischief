import { expect } from 'vitest';
import { Query } from '@engine/core';
import type { Node2D } from '@engine/elements';
import { RibbonTabs } from '@gui';
import type { GameLevelScene } from '@game/scenes';
import SolutionBoard from '@src/game/scenes/level/SolutionBoard';

/** Solution and Result have to be where one looks for them, in all places */
export function expectTabsBelowBoard(scene: GameLevelScene) {
  const [board] = Query.childrenByType(SolutionBoard, scene);
  const [tabs] = Query.childrenByType(RibbonTabs, scene);
  // It makes them bigger
  const { position, width } = tabs.parent as Node2D;
  const left = position.x - board.position.x;
  expect(left).toBeGreaterThanOrEqual(-1);
  // On a phone they are a bit wider than the board of the jetty
  expect(left + width).toBeLessThan(board.width + 16);
  const gap = position.y - (board.position.y + board.height);
  expect(gap).toBeGreaterThanOrEqual(-1);
  // In the deck there is a yard between them
  expect(gap).toBeLessThan(16);
}
