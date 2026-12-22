import { GlobalContext } from '@engine/core';
import type { DeviceInfo } from '@engine/utils';

export function isPhone(): boolean {
  return (
    GlobalContext.get<DeviceInfo | undefined>('deviceInfo')?.isMobile ?? false
  );
}

/**
 * How much bigger controls must be when the scene around them does not become
 * bigger on phones, like in the gallery. Never enlarge parts of a control: put the
 * whole thing into a `Magnifier`. Menus don't need it, they fill the screen.
 */
export const getUiScale = () => (isPhone() ? 2 : 1);
