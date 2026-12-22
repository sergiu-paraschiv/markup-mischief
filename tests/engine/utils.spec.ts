import { describe, expect, it, vi } from 'vitest';
import { DeviceDetection } from '@engine/utils';

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  androidPhone:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36',
  androidTablet:
    'Mozilla/5.0 (Linux; Android 14; SM-X900) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  desktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
};

describe('DeviceDetection', () => {
  it.each([
    ['iphone', true, false],
    ['androidPhone', true, false],
    ['androidTablet', false, true],
    ['ipad', false, true],
    ['desktop', false, false],
  ] as const)('%s: phone=%s tablet=%s', (device, phone, tablet) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(UA[device]);
    expect(DeviceDetection.isMobilePhone()).toBe(phone);
    expect(DeviceDetection.isTablet()).toBe(tablet);
    expect(DeviceDetection.getDeviceInfo()).toMatchObject({
      isMobile: phone,
      isTablet: tablet,
      isDesktop: !phone && !tablet,
      userAgent: UA[device],
    });
  });

  it('detects touch from the number of touch points', () => {
    const points = vi.spyOn(navigator, 'maxTouchPoints', 'get');
    points.mockReturnValue(5);
    expect(DeviceDetection.hasTouch()).toBe(true);
    if (!('ontouchstart' in window)) {
      points.mockReturnValue(0);
      expect(DeviceDetection.hasTouch()).toBe(false);
    }
  });

  it('detects orientation', () => {
    vi.stubGlobal('innerWidth', 400);
    vi.stubGlobal('innerHeight', 800);
    expect(DeviceDetection.getOrientation()).toBe('portrait');
    vi.stubGlobal('innerHeight', 300);
    expect(DeviceDetection.getOrientation()).toBe('landscape');
  });

  it('detects an installed PWA', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia');
    matchMedia.mockReturnValue({ matches: false } as MediaQueryList);
    expect(DeviceDetection.isPWA()).toBe(false);
    matchMedia.mockReturnValue({ matches: true } as MediaQueryList);
    expect(DeviceDetection.isPWA()).toBe(true);
  });
});
