/** Loading and the first drawing are always slow, and say nothing */
const WARM_UP_MS = 1000;
const ROUND_MS = 2000;
/** One slow round can have other reasons, like a computer that just started */
const SLOW_ROUNDS = 2;
/** After such a long time without a frame, the player was somewhere else */
const LONGEST_FRAME_MS = 3000;
/**
 * The screen is drawn less often than this on slow computers. Devices that
 * save their battery draw exactly 30 times per second, which is no reason to
 * show less.
 */
export const SLOWEST_FPS = 25;

const getMedian = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/**
 * Finds out once whether this computer can draw something fast enough. A
 * single slow frame does not count, only how long most of them take.
 */
export default class SpeedCheck {
  private previous: number | undefined;
  private warmUpLeft = WARM_UP_MS;
  private frames: number[] = [];
  private measured = 0;
  private slowRounds = 0;
  private isDone = false;

  /** @param slowestFps What is slower than this is too slow */
  constructor(
    private readonly onSlow: () => void,
    private readonly slowestFps = SLOWEST_FPS
  ) {}

  /** To be called for every frame that shows it */
  public onFrame(now: number): void {
    const { previous } = this;
    this.previous = now;
    if (this.isDone || previous === undefined) return;

    const duration = now - previous;
    if (duration > LONGEST_FRAME_MS) {
      this.pause();
      return;
    }
    if (this.warmUpLeft > 0) {
      this.warmUpLeft -= duration;
      return;
    }
    this.frames.push(duration);
    this.measured += duration;
    if (this.measured >= ROUND_MS) {
      this.finishRound();
    }
  }

  /** It is not shown for a while. What was measured still counts. */
  public pause(): void {
    this.previous = undefined;
    this.warmUpLeft = WARM_UP_MS;
  }

  private finishRound(): void {
    const isSlow = getMedian(this.frames) > 1000 / this.slowestFps;
    this.frames = [];
    this.measured = 0;
    this.slowRounds += 1;
    if (!isSlow) {
      this.isDone = true;
    } else if (this.slowRounds === SLOW_ROUNDS) {
      this.isDone = true;
      this.onSlow();
    }
  }
}
