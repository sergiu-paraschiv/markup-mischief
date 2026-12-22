import { GlobalContext } from '@engine/core';
import type { DeviceInfo } from '@engine/utils';

/** On phones the pixels of controls are twice as big, to be easy to hit */
export function getControlScale(): number {
  return GlobalContext.get<DeviceInfo | undefined>('deviceInfo')?.isMobile
    ? 2
    : 1;
}
