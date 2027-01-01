// Keep a short lead-in for initial consonants. Count silence in ms at 16 kHz PCM16.
// A playing file or scheduled PCM buffer has a real end. Preserve its
// internal pauses. Continuous remote streams need a silence threshold.
export class VideoTurn {
  private previous?: ArrayBuffer;
  private quiet = 0;
  private transmitting = false;
  private pending = 0;
  private lastEnd = 0;
  private discard = false;
  constructor(
    private send: (packet: object) => void,
    private state: (playing: boolean) => void,
  ) {}
  private audio(bytes: ArrayBuffer) {
    this.send({
      command: 'audio',
      audio: btoa(String.fromCharCode(...new Uint8Array(bytes))),
      sampleRate: 16000,
      encoding: 'PCM16',
    });
  }
  read(bytes: ArrayBuffer, peak: number, sourceActive?: boolean) {
    if (peak < 0.003) {
      if (!this.transmitting) {
        this.previous = bytes;
        return;
      }
      if (sourceActive) this.quiet = 0;
      else this.quiet += bytes.byteLength / 32;
      if (this.quiet >= (sourceActive === false ? 320 : 800)) {
        this.transmitting = false;
        this.send({ command: 'audio_end' });
        this.lastEnd = performance.now();
        return;
      }
    } else {
      if (peak > 0.007) this.discard = false;
      this.quiet = 0;
    }
    if (this.discard) return;
    if (!this.transmitting) {
      this.transmitting = true;
      this.pending++;
      this.state(true);
      if (this.previous) this.audio(this.previous);
      this.previous = undefined;
    }
    this.audio(bytes);
  }
  finished() {
    if (!this.pending) return; // Late playback_finished after interruption.
    this.pending--;
    if (!this.pending) this.state(false);
  }
  stalled(now: number) {
    return this.pending > 0 && !this.transmitting && now - this.lastEnd > 12000;
  }
  interrupt() {
    if (this.pending) this.send({ command: 'interrupt' });
    this.transmitting = false;
    this.pending = this.quiet = 0;
    this.previous = undefined;
    this.discard = true;
    this.state(false);
  }
}

export function frameGeometry(width: number, height: number) {
  // Pad the nearest supported ratio. Never zoom in, crop, or swap portraits.
  const aspect = width / height;
  const [cols, rows] =
    aspect < Math.sqrt(((9 / 16) * 2) / 3) ? [9, 16] : aspect < Math.sqrt(2 / 3) ? [2, 3] : [1, 1];
  const k = Math.ceil(Math.max(width / cols, height / rows));
  return { width: cols * k, height: rows * k, aspect: cols + 'x' + rows };
}
