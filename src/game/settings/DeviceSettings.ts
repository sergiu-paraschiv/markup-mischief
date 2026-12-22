export type FontStyle = 'pixel' | 'crisp';

const STORAGE_KEY = 'markup-mischief:settings';
const FONTS: FontStyle[] = ['pixel', 'crisp'];

/**
 * What the player chose on this device. Not to be confused with the settings
 * of the course on the server, see SettingsService.
 */
export class DeviceSettings {
  private static instance: DeviceSettings | undefined;
  private _font: FontStyle = 'pixel';

  private constructor() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      if (FONTS.includes(stored?.font)) {
        this._font = stored.font;
      }
    } catch {
      // Storage is turned off or damaged: the defaults are fine
    }
  }

  static getInstance(): DeviceSettings {
    DeviceSettings.instance ??= new DeviceSettings();
    return DeviceSettings.instance;
  }

  get font(): FontStyle {
    return this._font;
  }

  set font(font: FontStyle) {
    this._font = font;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ font }));
    } catch {
      // Then it lasts until the page is closed
    }
  }
}
