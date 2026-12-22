import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkLoop } from '@engine/core';
import { FrameClock } from '@tests/helpers/frameClock';

function setHidden(hidden: boolean) {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
  document.dispatchEvent(new window.Event('visibilitychange'));
}

describe('WorkLoop', () => {
  let clock: FrameClock;
  beforeEach(() => {
    clock = new FrameClock();
  });

  it('uses the first frame only to learn the time', () => {
    const work = vi.fn();
    new WorkLoop(work).start(100);
    clock.frameAt(1000);
    expect(work).not.toHaveBeenCalled();
    clock.frameAt(1010);
    expect(work).toHaveBeenCalledExactlyOnceWith(1010, 10);
  });

  it('skips frames that come faster than the limit', () => {
    const work = vi.fn();
    new WorkLoop(work).start(50); // 20ms
    clock.frameAt(1000);
    for (let t = 1005; t <= 1100; t += 5) clock.frameAt(t);
    expect(work.mock.calls.map(([time]) => time)).toEqual([
      1020, 1040, 1060, 1080, 1100,
    ]);
  });

  it('reports real elapsed time and carries the remainder over', () => {
    const work = vi.fn();
    new WorkLoop(work).start(50);
    clock.frameAt(1000);
    clock.frameAt(1030); // 10ms over
    clock.frameAt(1041); // 21ms since the adjusted time
    expect(work.mock.calls).toEqual([
      [1030, 30],
      [1041, 11],
    ]);
  });

  it('stops while the page is hidden and restarts without a time jump', () => {
    const work = vi.fn();
    new WorkLoop(work).start(100);
    clock.frameAt(1000);
    setHidden(true);
    clock.frameAt(1010);
    expect(work).not.toHaveBeenCalled();
    expect(clock.pending).toBe(0);

    setHidden(false);
    clock.frameAt(90_000);
    clock.frameAt(90_010);
    expect(work).toHaveBeenCalledExactlyOnceWith(90_010, 10);
  });

  it('runs one frame loop however often the tab is switched', () => {
    // Browsers run no frames while hidden, so the old loop never sees the stop.

    const local = new FrameClock();
    new WorkLoop(() => undefined).start(60);
    local.tick();
    for (let i = 0; i < 5; i += 1) {
      setHidden(true);
      setHidden(false);
    }
    expect(local.pending).toBe(1);
  });

  it('does not start on tab focus if it was never started', () => {
    const local = new FrameClock();
    new WorkLoop(() => undefined);
    setHidden(true);
    setHidden(false);
    expect(local.pending).toBe(0);
  });

  it('keeps every frame of a real 60 Hz display at a 60 FPS cap', () => {
    // Chrome rounds timestamps to 0.1ms: 16.6 / 16.7 / 16.7. 16.6 < 16.667.

    const local = new FrameClock();
    const work = vi.fn();
    new WorkLoop(work).start(60);
    const frames = 600;
    for (let i = 0; i <= frames; i += 1) {
      local.frameAt(1000 + Math.floor((i * 10_000) / 60) / 10);
    }
    expect(work.mock.calls.length).toBe(600);
  });
});
