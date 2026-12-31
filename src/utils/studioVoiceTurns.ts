const MIN_SPEECH_MS = 180;
const SILENCE_MS = 650;
const MAX_TURN_MS = 15000;
const PRE_ROLL_MS = 200;

// This only drives the microphone indicator. Activity never submits words,
// changes providers or interrupts an answer.
export class BrowserSpeechWatch {
  private first?: number;
  private last = 0;
  private ignoreUntil = 0;
  private stalled = false;

  reset() {
    this.first = undefined;
    this.stalled = false;
    this.ignoreUntil = 0;
  }

  transcript(now: number) {
    this.reset();
    this.ignoreUntil = now + 500;
  }

  sample(now: number, active: boolean): 'quiet' | 'hearing' | 'stalled' {
    if (this.stalled) return 'stalled';
    if (now < this.ignoreUntil) return 'quiet';
    if (active) {
      if (this.first === undefined || (now - this.last > 200 && this.last - this.first < MIN_SPEECH_MS))
        this.first = now;
      this.last = now;
    }
    if (this.first === undefined || this.last - this.first < MIN_SPEECH_MS) return 'quiet';
    this.stalled = now - this.last > 1700 || now - this.first > 5000;
    return this.stalled ? 'stalled' : 'hearing';
  }
}

export class StudioVoiceTurns {
  private speechStart: number | null = null;
  private lastSpeech = 0;
  private speechMs = 0;

  reset() {
    this.speechStart = null;
    this.lastSpeech = 0;
    this.speechMs = 0;
  }

  frame(samples: Float32Array, sampleRate: number, end: number) {
    if (!samples.length || !Number.isFinite(sampleRate) || sampleRate <= 0) return;
    const duration = 1000 * samples.length / sampleRate;
    let squares = 0;
    for (const sample of samples) squares += sample * sample;
    const audible = Math.sqrt(squares / samples.length) >= 0.014;

    if (audible) {
      this.speechStart ??= end - duration;
      this.lastSpeech = end;
      this.speechMs += duration;
    }
    if (this.speechStart === null) return;
    const silence = end - this.lastSpeech;
    if (silence < SILENCE_MS && end - this.speechStart < MAX_TURN_MS) return;
    const turn = this.speechMs >= MIN_SPEECH_MS
      ? { start: this.speechStart - PRE_ROLL_MS, end: Math.min(end, this.lastSpeech + 150) }
      : undefined;
    this.reset();
    return turn;
  }
}
