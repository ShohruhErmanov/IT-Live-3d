const WINDOW = 45;
/** Longer pauses are idle time (the picture is only drawn on demand), loading or a hidden tab. */
const PAUSE_S = 0.25;

/** Decides from frame times whether the device is too slow. Pure, so that it can be tested without a GPU. */
export class FrameRateWatch {
  private times: number[] = [];

  constructor(private readonly targetFps: number) {}

  /** Reports a slow device once per full window of continuous frames. */
  isTooSlow(frameTime: number): boolean {
    if (frameTime > PAUSE_S) {
      this.times = [];
      return false;
    }
    this.times.push(frameTime);
    if (this.times.length < WINDOW) return false;
    const median = [...this.times].sort((a, b) => a - b)[Math.floor(WINDOW / 2)]!;
    this.times = [];
    return median > 1 / this.targetFps;
  }
}
