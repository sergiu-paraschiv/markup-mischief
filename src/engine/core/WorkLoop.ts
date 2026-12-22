/** How much too early a frame may be and still count as on time */
const TOLERANCE_MS = 1;

type WorkFn = (currentTime: number, deltaTime: number) => void;

export default class WorkLoop {
  private maxFps: number;
  private fpsInterval: number;
  private previousTime: number;
  private adjustedPreviousTime: number;
  private stopRequested: boolean;
  private started = false;
  private frameRequested = false;

  constructor(private readonly workFn: WorkFn) {
    this.maxFps = 10;
    this.fpsInterval = this.computeFpsInterval();
    this.previousTime = 0;
    this.adjustedPreviousTime = 0;
    this.stopRequested = false;

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopRequested = true;
      } else if (this.started) {
        this.start(this.maxFps);
      }
    });
  }

  start(maxFps: number): void {
    this.maxFps = maxFps;
    this.fpsInterval = this.computeFpsInterval();
    this.previousTime = 0;
    this.adjustedPreviousTime = 0;
    this.stopRequested = false;
    this.started = true;

    this.requestFrame();
  }

  private requestFrame() {
    // Browsers run no frames in a hidden tab, so one can still be waiting
    if (this.frameRequested) {
      return;
    }
    this.frameRequested = true;
    requestAnimationFrame(this.workLoop.bind(this));
  }

  private workLoop(currentTime: number) {
    this.frameRequested = false;

    if (this.stopRequested) {
      return;
    }

    if (this.previousTime === 0) {
      this.previousTime = currentTime;
      this.adjustedPreviousTime = currentTime;
    } else {
      // Displays are not exactly on time, and browsers round the timestamps
      const intervals = Math.floor(
        (currentTime - this.adjustedPreviousTime + TOLERANCE_MS) /
          this.fpsInterval
      );
      if (intervals >= 1) {
        this.workFn(currentTime, currentTime - this.previousTime);
        this.adjustedPreviousTime += intervals * this.fpsInterval;
        this.previousTime = currentTime;
      }
    }

    this.requestFrame();
  }

  private computeFpsInterval() {
    return 1000 / this.maxFps;
  }
}
