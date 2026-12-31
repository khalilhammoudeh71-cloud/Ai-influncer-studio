import { maxDelay } from './voiceDelay';

// Prime the existing speaker delay before a new reply. Shorten the buffer
// only while its read head is still in silence, preserving the first sound.
export class MouthStart {
  private idle: number[] = [];
  private baseline?: number;
  private start?: number;
  private previous?: number;
  private motion?: number;
  private presented?: number;
  private lastSound = -Infinity;
  private lastFrame = -Infinity;
  constructor(
    private set: (ms: number) => void,
    private settle?: (ms: number) => void,
  ) {}
  get waiting() { return this.baseline !== undefined; }

  arm(now: number) {
    if (this.waiting || this.idle.length < 3 || now - this.lastFrame > 250 ||
      now - this.lastSound < maxDelay + 100) return;
    this.baseline = [...this.idle].sort((a, b) => a - b)[1];
    this.set(maxDelay);
  }
  frame(time: number, opening: number) {
    this.lastFrame = time;
    this.idle.push(opening);
    if (this.idle.length > 3) this.idle.shift();
    if (this.baseline === undefined || this.start === undefined) return;
    if (Math.abs(opening - this.baseline) < .045) this.previous = undefined;
    else {
      if (this.previous !== undefined && time - this.previous < 170) this.motion ??= this.previous;
      this.previous = time;
    }
  }
  sample(now: number, rms: number, presented = now) {
    if (rms >= .003) this.lastSound = now;
    if (!this.waiting) return;
    if (rms >= .003 && this.start === undefined) {
      this.start = now;
      this.presented = presented;
    }
    if (this.start === undefined) return;
    const elapsed = now - this.start;
    // A missing frame is not a measurement of lip lag. Release buffered
    // speech promptly if the picture stops, then settle at the next pause.
    const stale = now - this.lastFrame > 210;
    if (this.motion === undefined && !stale && elapsed < 1200) return;
    // Include the 30 ms RMS window and one polling interval as pre-roll.
    // The audio clock itself bounds the wait even in a throttled tab.
    const initial = Math.min(maxDelay, Math.ceil((elapsed + 65) / 5) * 5);
    // The first frame is the observed onset. The confirmation frame and
    // queued device audio should only delay the start, not the whole turn.
    const offset = this.motion !== undefined && this.presented !== undefined
      ? Math.max(0, Math.ceil((this.motion - this.presented + 25) / 5) * 5) : undefined;
    this.cancel();
    this.set(initial);
    if (offset === undefined || offset < initial) this.settle?.(offset ?? 0);
  }
  cancel() {
    this.baseline = this.start = this.previous = undefined;
    this.motion = this.presented = undefined;
  }
}
