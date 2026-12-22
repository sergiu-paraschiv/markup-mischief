import { vi } from 'vitest';
import { GlobalContext, Scene, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import { DeviceSettings, type FontStyle } from '@game/settings';
import { loadGameAssets } from './gameAssets';
import { readRGBA } from './pixels';
import { Stage } from './stage';

/** Call it before a control is made: its size depends on the device */
export const useDevice = (device: 'computer' | 'phone') =>
  GlobalContext.set('deviceInfo', { isMobile: device === 'phone' });

export async function setUpGui(font: FontStyle = 'pixel') {
  await loadGameAssets();
  // Setting it would save it, and the next test file would start with it
  vi.spyOn(DeviceSettings.getInstance(), 'font', 'get').mockReturnValue(font);
}

/** Puts a control on a real page, where it can be clicked */
export function mount(node: Node2D, width = 200, height = 150): Stage {
  if (node.ownPosition.x === 0 && node.ownPosition.y === 0) {
    node.position = new Vector(20, 20);
  }
  return new Stage(width, height, { scene: new Scene([node]) }).render(2);
}

/** What a screen reader says for an element: its name */
export const nameOf = (element: Element | undefined) =>
  element?.getAttribute('aria-label') ?? element?.textContent ?? '';

/** The colours in a picture, for "does it look different" */
export const look = (stage: Stage) =>
  readRGBA(stage.render(2).canvas).join(',');
