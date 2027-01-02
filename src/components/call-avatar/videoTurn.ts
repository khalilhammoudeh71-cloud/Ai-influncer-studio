// Keep a short lead-in for initial consonants. Measure silence in milliseconds of mono PCM16.
// A playing file or scheduled PCM buffer has a real end. Preserve its
// internal pauses. Continuous remote streams need a silence threshold.
export class VideoTurn {
  private readonly lead: ArrayBuffer[] = [];
  private silentBytes = 0;
  private floorMs = 0;
  private floorPeak = 0;
  private leadBytes = 0;
  private quiet = 0;
  private voicedMs = 0;
  private continuousMs = 0;
  private pauseMs = 0;
  private resumedMs?: number;
  private onsetPeak = 0;
  private recentPeak = 0;
  private softMs = 0;
  private accentMs = 0;
  private transmitting = false;
  private pending = 0;
  private lastEnd = 0;
  get playbackPending() { return this.pending > 0; }
  constructor(
    private send: (packet: object) => void,
    private state: (playing: boolean) => void,
    private readonly sampleRate: 16000 | 24000 = 16000,
    private readonly phraseBreak?: () => void,
    private readonly sustainedSpeech?: () => void,
    private readonly openingEmphasis?: () => void,
  ) {}
  private audio(bytes: ArrayBuffer) {
    this.send({
      command: 'audio',
      audio: btoa(String.fromCharCode(...new Uint8Array(bytes))),
      sampleRate: this.sampleRate,
      encoding: 'PCM16',
    });
  }
  private resetEmphasis() {
    this.recentPeak = this.softMs = this.accentMs = 0;
  }
  // A connected sentence may have no silence. Listen for a sustained rise
  // after a softer run, relative to this speaker's recent level. A single
  // plosive, constant volume or a clock tick alone cannot trigger a gesture.
  private emphasized(peak: number, ms: number) {
    this.recentPeak = Math.max(peak, this.recentPeak * Math.exp(-ms / 650));
    if (peak < this.recentPeak * .4) {
      this.softMs += ms;
      this.accentMs = 0;
    } else if (this.voicedMs >= 520 && this.softMs >= 100 && peak >= this.recentPeak * .65) {
      this.accentMs += ms;
    } else {
      this.softMs = this.accentMs = 0;
    }
    if (this.accentMs < 60) return false;
    if (this.voicedMs >= 1500) return true;
    // A short answer can end before the first phrase break. Offer this
    // smaller beat without consuming a later change of thought or mood.
    this.resetEmphasis();
    this.openingEmphasis?.();
    return false;
  }
  read(bytes: ArrayBuffer, peak: number, sourceActive?: boolean, hostSpeaking = false) {
    const durationMs = bytes.byteLength * 500 / this.sampleRate;
    // A hosted voice can begin with several quiet packets. During confirmed
    // speech, forward a rising onset without waiting for the first loud vowel.
    // Require two adjacent full packets and preserve the usual lead-in.
    const opening = hostSpeaking && !this.transmitting && durationMs >= 20 && peak >= .001 && peak < .003;
    const rising = opening && this.onsetPeak > 0 && peak >= this.onsetPeak * 1.5;
    this.onsetPeak = opening && !rising ? peak : 0;
    // Some remote decoders never reach digital silence. Recognize a
    // stationary floor only during idle on a continuous host. Preserve
    // every changing packet and every confirmed soft speech onset.
    const idle = !this.transmitting && !hostSpeaking && sourceActive === undefined &&
      peak > 3 / 32767 && peak <= 16 / 32767;
    if (!idle || Math.abs(peak - this.floorPeak) > 2 / 32767) {
      this.floorMs = 0;
      this.floorPeak = peak;
    }
    if (idle) this.floorMs += durationMs;
    if (peak < 0.003 && !rising) {
      if (!this.transmitting) {
        // Keep up to 120 ms, including soft consonants just below threshold.
        // Decoders can leave a few PCM units of noise between replies.
        // Keep one packet of that floor and all quiet word onsets.
        const floor = peak <= 3 / 32767;
        const limit = 120 * this.sampleRate / 500;
        const onlySilence = this.silentBytes === this.leadBytes;
        this.silentBytes = floor ? this.silentBytes + bytes.byteLength : 0;
        if (this.floorMs >= 180 || (floor && (onlySilence || this.silentBytes >= limit))) {
          this.lead.length = this.leadBytes = 0;
          this.silentBytes = bytes.byteLength;
        }
        this.lead.push(bytes);
        this.leadBytes += bytes.byteLength;
        while (this.lead.length > 1 && this.leadBytes > limit)
          this.leadBytes -= this.lead.shift()!.byteLength;
        return;
      }
      this.pauseMs += durationMs;
      this.resetEmphasis();
      this.resumedMs = undefined;
      if (sourceActive) this.quiet = 0;
      else this.quiet += durationMs;
      if (this.quiet >= (sourceActive === false ? 320 : 800)) {
        this.transmitting = false;
        this.continuousMs = this.voicedMs = this.pauseMs = 0;
        this.send({ command: 'audio_end' });
        this.lastEnd = performance.now();
        return;
      }
    } else {
      // A short second clause can carry the point. Wait for a real
      // break and renewed voicing, and let the reaction limit it per turn.
      if (this.pauseMs >= 180 && this.voicedMs >= 1200) this.resumedMs = 0;
      if (this.resumedMs !== undefined) this.resumedMs += durationMs;
      if ((this.resumedMs ?? 0) >= 60 || this.emphasized(peak, durationMs)) {
        this.resumedMs = undefined;
        this.voicedMs = 0;
        this.resetEmphasis();
        this.continuousMs = 0;
        this.phraseBreak?.();
      }
      // Count actual speech once per uninterrupted stretch. Silence and
      // time spent waiting on the renderer do not count as body movement.
      const before = this.continuousMs;
      this.continuousMs += durationMs;
      if (before < 2400 && this.continuousMs >= 2400) this.sustainedSpeech?.();
      this.voicedMs += durationMs;
      this.pauseMs = 0;
      this.quiet = 0;
    }
    if (!this.transmitting) {
      this.transmitting = true;
      this.pending++;
      this.state(true);
      for (const packet of this.lead) this.audio(packet);
      this.lead.length = this.leadBytes = 0;
      this.silentBytes = 0;
    }
    this.audio(bytes);
  }
  finished(interrupted = false) {
    // interrupt() already retired this turn. Its acknowledgement may arrive
    // after the next reply starts, even on an ordered socket.
    // A normal completion may also cross the interrupt in flight. Only
    // segments for which we already sent audio_end can have completed.
    if (interrupted || this.pending <= Number(this.transmitting)) return;
    this.pending--;
    if (!this.pending) this.state(false);
  }
  stalled(now: number) {
    return this.pending > 0 && !this.transmitting && now - this.lastEnd > 12000;
  }
  // A series of audio_end packets can outlive the remote completion
  // notifications. Check for a real return only near the existing deadline.
  // Never replay the audio or interrupt the next turn to clear that debt.
  checkPlayback(now: number, tail: () => 'drained' | 'pending' | undefined) {
    if (!this.pending || this.transmitting || now - this.lastEnd < 9000) return false;
    const evidence = tail();
    if (!this.stalled(now)) return false;
    if (evidence === 'drained') {
      this.pending = 0;
      this.state(false);
      return false;
    }
    // Allow a delayed speaker to finish, but don't mask a lost stream.
    return evidence !== 'pending' || now - this.lastEnd >= 17000;
  }
  interrupt() {
    const active = this.pending > 0;
    if (active) this.send({ command: 'interrupt' });
    this.transmitting = false;
    this.floorMs = this.floorPeak = 0;
    this.onsetPeak = this.pending = this.quiet = 0;
    this.resetEmphasis();
    this.resumedMs = undefined;
    this.continuousMs = this.voicedMs = this.pauseMs = 0;
    this.silentBytes = 0;
    // The worklet generation rejects stale packets, even for quiet replies.
    this.lead.length = this.leadBytes = 0;
    if (active) this.state(false);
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
