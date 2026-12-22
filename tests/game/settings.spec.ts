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
