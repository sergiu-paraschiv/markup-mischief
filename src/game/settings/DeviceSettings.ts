export type FontStyle = 'pixel' | 'crisp';
/** `minimal` is without story and decoration, for the course */
export type PlayStyle = 'story' | 'minimal';
type Switch = 'on' | 'off';

const STORAGE_KEY = 'markup-mischief:settings';
const FONTS: FontStyle[] = ['pixel', 'crisp'];
const PLAY_STYLES: PlayStyle[] = ['story', 'minimal'];
const SWITCH: Switch[] = ['on', 'off'];
/** Then the computer gets another chance: maybe it was only busy */
const REMEMBER_SLOW_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredSettings {
  font: FontStyle;
  /** What the player chose. Only until they log out. */
  playStyle?: PlayStyle;
  /** What the server said last, for when it cannot be reached */
  defaultPlayStyle?: PlayStyle;
  /** When the scenery of the menus was too slow, in milliseconds */
  slowSceneryAt?: number;
  /** What the player chose for the levels */
  light?: Switch;
  /** When the light in the levels was too slow, in milliseconds */
  slowLightAt?: number;
}

const isRecent = (time = -Infinity) => {
  const age = Date.now() - time;
  return age >= 0 && age < REMEMBER_SLOW_MS;
};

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
        slowSceneryAt: Number(stored?.slowSceneryAt) || undefined,
        light: find(SWITCH, stored?.light),
        slowLightAt: Number(stored?.slowLightAt) || undefined,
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

  /** Whether the scenery behind the menus was too slow here a while ago */
  get isSceneryTooSlow(): boolean {
    return isRecent(this.settings.slowSceneryAt);
  }

  set isSceneryTooSlow(isTooSlow: boolean) {
    this.change({ slowSceneryAt: isTooSlow ? Date.now() : undefined });
  }

  /** Light and shadows in the levels: on, unless it was too slow here */
  get hasLight(): boolean {
    const { light, slowLightAt } = this.settings;
    return light ? light === 'on' : !isRecent(slowLightAt);
  }

  set hasLight(hasLight: boolean) {
    this.change({ light: hasLight ? 'on' : 'off' });
  }

  /** Then it stays like that, however slow it is */
  get isLightChosen(): boolean {
    return this.settings.light !== undefined;
  }

  noteSlowLight(): void {
    this.change({ slowLightAt: Date.now() });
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
