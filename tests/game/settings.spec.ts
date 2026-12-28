import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceSettings } from '@game/settings';

const forget = () => {
  DeviceSettings['instance'] = undefined;
};

beforeEach(() => {
  localStorage.clear();
  forget();
});

describe('DeviceSettings', () => {
  it('starts with the pixel font and remembers another choice', () => {
    expect(DeviceSettings.getInstance().font).toBe('pixel');
    DeviceSettings.getInstance().font = 'crisp';
    forget();
    expect(DeviceSettings.getInstance().font).toBe('crisp');
  });

  it.each(['{', 'null', '{"font":"wingdings"}', '7'])(
    'ignores damaged storage: %s',
    stored => {
      localStorage.setItem('markup-mischief:settings', stored);
      expect(DeviceSettings.getInstance().font).toBe('pixel');
    }
  );

  it('remembers for a week that the scenery is too slow', () => {
    vi.useFakeTimers({ now: new Date('2026-05-01') });
    expect(DeviceSettings.getInstance().isSceneryTooSlow).toBe(false);
    DeviceSettings.getInstance().isSceneryTooSlow = true;
    vi.setSystemTime(new Date('2026-05-07'));
    forget();
    expect(DeviceSettings.getInstance().isSceneryTooSlow).toBe(true);
    vi.setSystemTime(new Date('2026-05-09'));
    expect(DeviceSettings.getInstance().isSceneryTooSlow).toBe(false);
    // The clock of the computer was wrong
    vi.setSystemTime(new Date('2020-01-01'));
    expect(DeviceSettings.getInstance().isSceneryTooSlow).toBe(false);

    vi.setSystemTime(new Date('2026-05-02'));
    DeviceSettings.getInstance().isSceneryTooSlow = false;
    expect(DeviceSettings.getInstance().isSceneryTooSlow).toBe(false);
    vi.useRealTimers();
  });

  it('has light until it is too slow or not wanted', () => {
    vi.useFakeTimers({ now: new Date('2026-05-01') });
    expect(DeviceSettings.getInstance().hasLight).toBe(true);
    DeviceSettings.getInstance().noteSlowLight();
    forget();
    expect(DeviceSettings.getInstance().hasLight).toBe(false);
    expect(DeviceSettings.getInstance().isLightChosen).toBe(false);
    vi.setSystemTime(new Date('2026-05-09'));
    expect(DeviceSettings.getInstance().hasLight).toBe(true);

    // Whatever the player chose counts more
    DeviceSettings.getInstance().noteSlowLight();
    DeviceSettings.getInstance().hasLight = true;
    forget();
    expect(DeviceSettings.getInstance().hasLight).toBe(true);
    DeviceSettings.getInstance().hasLight = false;
    forget();
    vi.setSystemTime(new Date('2026-06-09'));
    expect(DeviceSettings.getInstance().hasLight).toBe(false);
    expect(DeviceSettings.getInstance().isLightChosen).toBe(true);
    vi.useRealTimers();
  });

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    DeviceSettings.getInstance().font = 'crisp';
    expect(DeviceSettings.getInstance().font).toBe('crisp');
  });

  it('has a story unless the server or the player says otherwise', () => {
    const settings = DeviceSettings.getInstance();
    expect(settings.playStyle).toBe('story');
    settings.setDefaultPlayStyle(' Minimal ');
    expect(settings.playStyle).toBe('minimal');
    settings.playStyle = 'story';
    settings.font = 'crisp';
    forget();
    expect(DeviceSettings.getInstance().playStyle).toBe('story');
    DeviceSettings.getInstance().forgetPlayStyle();
    forget();
    expect(DeviceSettings.getInstance().playStyle).toBe('minimal');
    expect(DeviceSettings.getInstance().font).toBe('crisp');
    DeviceSettings.getInstance().setDefaultPlayStyle('something else');
    expect(DeviceSettings.getInstance().playStyle).toBe('story');
  });
});
