import { maxDelay } from './voiceDelay';

// Prime the existing speaker delay before a new reply. Shorten the buffer
// only while its read head is still in silence, preserving the first sound.
export class MouthStart {
  private idle: number[] = [];
  private baseline?: number;
  private start?: number;
  private previous?: number;
  private motion = false;
  private lastSound = -Infinity;
  private lastFrame = -Infinity;
  constructor(private set: (ms: number) => void) {}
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
      if (this.previous !== undefined && time - this.previous < 170) this.motion = true;
      this.previous = time;
    }
  }
  sample(now: number, rms: number) {
    if (rms >= .003) this.lastSound = now;
    if (!this.waiting) return;
    if (rms >= .003) this.start ??= now;
    if (this.start === undefined) return;
    const elapsed = now - this.start;
    if (!this.motion && elapsed < 1200) return;
    // Include the 30 ms RMS window and one polling interval as pre-roll.
    // The audio clock itself bounds the wait even in a throttled tab.
    this.cancel();
    this.set(Math.min(maxDelay, Math.ceil((elapsed + 65) / 5) * 5));
  }
  cancel() {
    this.baseline = this.start = this.previous = undefined;
    this.motion = false;
  }
}
