export type FontStyle = 'pixel' | 'crisp';
/** `minimal` is without story and decoration, for the course */
export type PlayStyle = 'story' | 'minimal';

const STORAGE_KEY = 'markup-mischief:settings';
const FONTS: FontStyle[] = ['pixel', 'crisp'];
const PLAY_STYLES: PlayStyle[] = ['story', 'minimal'];

interface StoredSettings {
  font: FontStyle;
  /** What the player chose. Only until they log out. */
  playStyle?: PlayStyle;
  /** What the server said last, for when it cannot be reached */
  defaultPlayStyle?: PlayStyle;
}

const find = <T>(options: T[], value: unknown) =>
  options.find(option => option === value);

/**
 * What the player chose on this device. Not to be confused with the settings
 * of the course on the server, see SettingsService.
 */
export class DeviceSettings {
  private static instance: DeviceSettings | undefined;
  private readonly settings: StoredSettings = { font: 'pixel' };

  private constructor() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      this.settings = {
        font: find(FONTS, stored?.font) ?? 'pixel',
        playStyle: find(PLAY_STYLES, stored?.playStyle),
        defaultPlayStyle: find(PLAY_STYLES, stored?.defaultPlayStyle),
      };
    } catch {
      // Storage is turned off or damaged: the defaults are fine
    }
  }

  static getInstance(): DeviceSettings {
    DeviceSettings.instance ??= new DeviceSettings();
    return DeviceSettings.instance;
  }

  get font(): FontStyle {
    return this.settings.font;
  }

  set font(font: FontStyle) {
    this.change({ font });
  }

  get playStyle(): PlayStyle {
    const { playStyle, defaultPlayStyle } = this.settings;
    return playStyle ?? defaultPlayStyle ?? 'story';
  }

  set playStyle(playStyle: PlayStyle) {
    this.change({ playStyle });
  }

  /** The next player on this computer starts like the server says again */
  forgetPlayStyle(): void {
    this.change({ playStyle: undefined });
  }

  /** Takes the setting of the server. Anything unknown means `story`. */
  setDefaultPlayStyle(value: string | null): void {
    this.change({
      defaultPlayStyle: find(PLAY_STYLES, value?.trim().toLowerCase()),
    });
  }

  private change(changes: Partial<StoredSettings>): void {
    Object.assign(this.settings, changes);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Then it lasts until the page is closed
    }
  }
}
