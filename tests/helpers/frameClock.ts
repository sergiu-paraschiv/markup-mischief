import { vi } from 'vitest';

export const FRAME = 1000 / 60;

/**
 * Replaces requestAnimationFrame with a hand-cranked one, so a test decides
 * exactly which frames happen and at what timestamps.
 */
export class FrameClock {
  now = 0;
  private callbacks: FrameRequestCallback[] = [];

  constructor() {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      this.callbacks.push(cb)
    );
  }

  /** How many callbacks are waiting for the next frame. */
  get pending() {
    return this.callbacks.length;
  }

  /** Runs one frame at an absolute timestamp. */
  frameAt(time: number) {
    this.now = time;
    const callbacks = this.callbacks;
    this.callbacks = [];
    callbacks.forEach(cb => cb(time));
  }

  /** Runs `count` frames, each `dt` ms after the previous one. */
  tick(count = 1, dt = FRAME) {
    for (let i = 0; i < count; i += 1) {
      this.frameAt(this.now + dt);
    }
  }
}
