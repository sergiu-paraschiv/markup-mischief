import { GlobalContext } from '@engine/core';
import type { DeviceInfo } from '@engine/utils';

/** The size of a letter on a tag, in pixels, on a computer */
const LETTER = 7.2;
const FONT_SIZE = 12;
const MARGIN = 2;
/**
 * Tags are easier to read and to grab on phones. They can't be bigger than
 * this: a held tag is lifted by its height, and must stay below the next
 * platform, 32 pixels up, to land on the one where the character stands. Some
 * levels also have no room for more.
 */
const PHONE_SCALE = 1.5;

export interface TagSize {
  width: number;
  height: number;
  fontSize: number;
  /** Between the edge of the paper and the text */
  margin: number;
}

/** How big a tag is on this device */
export function getTagSize(text: string): TagSize {
  const { isMobile } =
    GlobalContext.get<DeviceInfo | undefined>('deviceInfo') ?? {};
  const scale = isMobile ? PHONE_SCALE : 1;
  return {
    width: (text.length * LETTER + 2 * MARGIN) * scale,
    height: (FONT_SIZE + 2 * MARGIN) * scale,
    fontSize: FONT_SIZE * scale,
    margin: MARGIN * scale,
  };
}
