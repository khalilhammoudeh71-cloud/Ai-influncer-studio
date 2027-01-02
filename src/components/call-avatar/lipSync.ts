import { speechAgreement } from './motionDelay';
import { maxDelay } from './voiceDelay';
import { maxPictureDelay } from './pictureDelay';

// Milliseconds on the presentation clock and either pre-delay RMS or mouth
// opening relative to width. No images or audio samples leave the browser.
export type Sample = [number, number];

function correlation(sound: Sample[], mouth: Sample[], lag: number) {
  let j = 0, n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (const [time, level] of sound) {
    const target = time + lag;
    while (j + 1 < mouth.length && mouth[j][0] + mouth[j + 1][0] < 2 * target) j++;
    if (Math.abs(mouth[j][0] - target) > 60) continue;
    const a = Math.sqrt(level), b = mouth[j][1];
    x += a;
    y += b;
    xx += a * a;
    yy += b * b;
    xy += a * b;
    n++;
  }
  const dx = n * xx - x * x, dy = n * yy - y * y;
  if (n < sound.length * .75 || dx <= 0 || dy < (.01 * n) ** 2) return -1;
  return (n * xy - x * y) / Math.sqrt(dx * dy);
}

// Positive offsets delay the voice. A negative offset is useful only for
// a player with an independent picture buffer.
export function estimateDelay(sound: Sample[], mouth: Sample[], signed = false) {
  if (mouth.length < 25 || sound.length < 40) return;
  const levels = sound.map(([, v]) => v).sort((a, b) => a - b);
  const threshold = Math.max(.004, levels[Math.floor(levels.length * .95)] * .065);
  const speech = sound.filter(([, v]) => v > threshold);
  if (!speech.length) return;
  const start = speech[0][0], end = speech[speech.length - 1][0];
  if (end - start < 1100) return;
  // Long gaps can contain a smile, a breath or another listening reaction.
  // Keep both edges of each pause for alignment, but do not correlate the
  // middle of a silent interval with lip movement. Preserve absolute times.
  let next = 0;
  const span = sound.filter(([t]) => {
    if (t < start - 120 || t > end + 120) return false;
    while (next < speech.length && speech[next][0] < t) next++;
    if (!next || next === speech.length) return true;
    const before = t - speech[next - 1][0], after = speech[next][0] - t;
    return before + after < 700 || Math.min(before, after) <= 120;
  });
  if (span.length < 40) return;
  const candidates = [];
  // Search just beyond both limits. Otherwise a picture lead near the
  // negative limit can alias to a different syllable in the other direction.
  for (let lag = -maxPictureDelay - 150; lag <= maxDelay + 150; lag += 10)
    candidates.push({ lag, score: correlation(span, mouth, lag) });
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  // A very long hold can match a completely different phrase. Require a
  // stronger peak before a partial overlap can move the voice that far.
  if (best.lag > 500 && best.score < .8) return;
  if (best.score < .45 || (!signed && best.lag < -60) || best.lag < -maxPictureDelay || best.lag > maxDelay) return;
  if (candidates.some(c => Math.abs(c.lag - best.lag) > 150 && c.score > best.score - .08)) return;

  // A strong start can hide drift or a stall later in a long reply. Require
  // independent sections to agree before offering a single correction.
  const parts = end - start >= 6000 ? 3 : 2;
  for (let i = 0; i < parts; i++) {
    const section = span.slice(i * span.length / parts, (i + 1) * span.length / parts);
    const score = correlation(section, mouth, best.lag);
    if (score < .30) return;
    for (const c of candidates) {
      if (Math.abs(c.lag - best.lag) > 100 && correlation(section, mouth, c.lag) > score + .12) return;
    }
  }
  return signed ? best.lag : Math.max(0, best.lag);
}

export function offsetLabel(ms: number) {
  return (ms < 0 ? 'video delay' : 'voice delay') + ' · ' + Math.abs(ms) + ' ms';
}

type Adjustment = { leadIn?: number; measuredLeadIn?: number; current: () => number; apply: (ms: number) => void; observed?: (ms: number) => void };

// Inspect the audio at the speaker's read position, which can be hundreds of
// milliseconds behind the input. Move only inside a continuous quiet interval.
export function quietAdjustment(samples: Sample[], time: number, current: number, target: number) {
  const pointer = time - Math.max(0, current);
  let left = Infinity, right = -Infinity;
  for (let i = samples.length - 1; i >= 0; --i) {
    const [t, rms] = samples[i];
    if (t > pointer && (rms >= .003 || left - t > 55)) {
      left = Infinity;
      right = -Infinity;
    }
    if (rms >= .003 || (left !== Infinity && left - t > 55)) {
      if (t <= pointer) break;
      continue;
    }
    right = Math.max(right, t);
    left = Math.min(left, t);
    if (t < pointer - maxDelay) break;
  }
  if (left > pointer - 35 || right < Math.min(time, pointer + 35)) return current;
  // Before changing the picture, the entire audible buffer must have
  // drained into the same pause. Never hold both tracks simultaneously.
  if (current < 0 || target < 0) {
    // Flushing the delayed canvas also discards its queued frames. Cover
    // both the old and new picture hold before jumping at a pause.
    const drain = Math.max(120, 35 - current, 35 - target);
    if (right !== time || time - left < drain) return current;
    if (target < 0) return target;
  }
  const min = right === time ? 0 : Math.ceil((time - right + 35) / 5) * 5;
  const max = Math.floor((time - left - 35) / 5) * 5;
  return Math.min(max, Math.max(min, target));
}

export class LipSyncCheck {
  private sound: Sample[] = [];
  private mouth: Sample[] = [];
  private displayed: Sample[] = [];
  private lastVoice = -Infinity;
  private nextCheck = 0;
  private previous?: number;
  private evidenceThrough = -Infinity;
  private applied?: number;
  private anchor?: number;
  private openingExpires?: number;
  private confirmedAt = -Infinity;
  private confirmedFloor?: number;
  private resumeUntil?: number;
  private queue: number[] = [];
  private initialQueue?: number;
  private shift = 0;
  constructor(private adjustment?: Adjustment) {}
  // The opening guard protects the first syllable while evidence is sparse.
  // Live tracking can retire it once speech matches the visible mouth.
  private get measuredMargin() {
    return this.adjustment?.measuredLeadIn ?? this.adjustment?.leadIn ?? 0;
  }

  // The video buffer can change during a quiet turn. Measurements from the
  // previous reply must not override the new opening or its first pause.
  beginReply() {
    this.sound = [];
    this.mouth = [];
    this.displayed = [];
    this.lastVoice = -Infinity;
    this.nextCheck = 0;
    this.evidenceThrough = -Infinity;
    this.previous = this.anchor = this.applied = this.openingExpires = undefined;
    this.confirmedAt = -Infinity;
    this.confirmedFloor = undefined;
    this.resumeUntil = undefined;
    this.queue = [];
    this.initialQueue = undefined;
    this.shift = 0;
  }

  afterStall() {
    // Clear the samples across the gap. A correction already in use and
    // confirmed on consecutive checks can survive a brief interruption.
    const aligned = this.anchor !== undefined && this.adjustment &&
      Math.abs(this.adjustment.current() - this.delayAtPlayout(this.anchor)) < 30;
    const confirmedAt = this.confirmedAt;
    this.beginReply();
    this.resumeUntil = aligned ? confirmedAt + 4000 : -Infinity;
  }

  settleOpening(ms: number) {
    this.confirmedFloor = undefined;
    this.anchor = ms - this.shift;
    // One movement may be a smile or a breath. Require speech evidence
    // before carrying an opening adjustment beyond the first phrase.
    this.openingExpires = (this.sound.at(-1)?.[0] ?? 0) + 3200;
  }

  opening = (time: number, value: number, queuedMs?: number) => {
    // WebRTC may grow its video buffer during speech. Compare lip movements
    // at a common buffer depth and restore the current depth at playback.
    // Ignore single-frame jitter and missing receive timestamps (e.g. replays).
    if (this.adjustment && queuedMs !== undefined && queuedMs >= 0 && queuedMs <= maxDelay) {
      this.queue.push(queuedMs);
      if (this.queue.length > 3) this.queue.shift();
      if (this.queue.length === 3) {
        const depth = [...this.queue].sort((a, b) => a - b)[1];
        this.initialQueue ??= depth;
        this.shift = Math.round((depth - this.initialQueue) / 5) * 5;
      }
    }
    if (this.adjustment) {
      this.displayed.push([time, value]);
      if (this.displayed.length > 900) this.displayed.splice(0, 100);
    }
    const normalized = time - this.shift;
    if (this.mouth.length && normalized <= this.mouth[this.mouth.length - 1][0]) return;
    this.mouth.push([normalized, value]);
    if (this.adjustment && this.mouth.length > 900) this.mouth.splice(0, 100);
  };
  private estimate(samples: Sample[]) {
    const normalized = estimateDelay(samples, this.mouth, true) ?? speechAgreement(samples, this.mouth);
    if (normalized === undefined || !this.shift || normalized + this.shift >= 0) return normalized;
    // The latest packet queue can shrink *after* the words were shown.
    // Before advancing audio, require agreement from the actual frame times,
    // independent of the projection onto the current queue depth.
    const seen = estimateDelay(samples, this.displayed, true);
    if (seen === undefined || seen >= 0 || Math.abs(seen - (normalized + this.shift)) > 50) return;
    return normalized;
  }
  level = (time: number, value: number) => {
    this.sound.push([time, value]);
    if (!this.adjustment) return;
    if (this.resumeUntil !== undefined) {
      if (time > this.resumeUntil) this.anchor = this.adjustment.leadIn ?? 0;
      this.resumeUntil = undefined;
    }
    if (value >= .003) this.lastVoice = time;
    if (time >= this.nextCheck) {
      this.nextCheck = time + 800;
      this.sound = this.sound.filter(([t]) => t > time - 10000);
      this.mouth = this.mouth.filter(([t]) => t > time - 10000);
      this.displayed = this.displayed.filter(([t]) => t > time - 10000);
      // Prefer the latest phrase when the stream drifts. Give the newest
      // audio time to appear on video, then fall back to the longer sample
      // for sparse speech or an unusually large offset.
      let estimate: number | undefined;
      let evidence = this.sound;
      if (time - this.lastVoice < 2000) {
        const recent = this.sound.filter(([t]) => t > time - 4800 && t < time - 600);
        estimate = this.estimate(recent);
        if (estimate === undefined) estimate = this.estimate(this.sound);
        else evidence = recent;
      }
      // Apply the margin once to measured peaks. Startup and queue changes
      // already use absolute delays, so never accumulate it across pauses.
      if (estimate !== undefined) estimate += this.measuredMargin;
      const projected = estimate === undefined ? undefined : this.delayAtPlayout(estimate);
      if (projected !== undefined) this.adjustment.observed?.(projected);
      // The rolling windows overlap. Silence or late frames can produce
      // the same match again, even though no new words have been spoken.
      // Count only fresh voiced samples actually used in this estimate.
      const fresh = evidence.filter(([t, rms]) => t > this.evidenceThrough && rms >= .003);
      const enoughNewSpeech = fresh.length >= 4 && fresh[fresh.length - 1][0] - fresh[0][0] >= 240;
      if (enoughNewSpeech && estimate !== undefined && projected !== undefined && this.previous !== undefined &&
        Math.abs(this.previous - projected) <= 50) {
        this.anchor = estimate;
        this.confirmedAt = time;
        this.confirmedFloor = Math.min(this.measuredMargin, Math.max(this.previous, projected));
        this.openingExpires = undefined;
      }
      if (projected === undefined || this.previous === undefined || enoughNewSpeech) {
        this.previous = projected;
        this.evidenceThrough = time;
      }
    }
    const current = this.adjustment.current();
    if (this.openingExpires !== undefined && time >= this.openingExpires) {
      this.openingExpires = undefined;
      this.anchor = (this.adjustment.leadIn ?? 0) - this.shift;
    }
    // A post-stall reset can use verified silence even before speech resumes.
    if (this.anchor === undefined ||
      (this.lastVoice !== -Infinity && time - this.lastVoice > maxDelay + 100)) return;
    // A smaller receive queue can remove excess buffering, but only two
    // matching speech measurements can move playback below the margin.
    const target = Math.max(this.confirmedFloor ?? this.adjustment.leadIn ?? 0, this.delayAtPlayout(this.anchor));
    if (Math.abs(current - target) < 20) return;
    const next = quietAdjustment(this.sound, time, current, target);
    if (Math.abs(current - next) >= 20) {
      this.adjustment.apply(next);
      const actual = this.adjustment.current();
      if (actual !== current) this.applied = actual;
      // Respect the session's minimum without repeatedly requesting a value
      // below it in every audio poll.
      if (actual !== next) this.anchor = actual - this.shift;
    }
  };
  private delayAtPlayout(ms: number) {
    return Math.max(-maxPictureDelay, Math.min(maxDelay, ms + this.shift));
  }
  result() {
    const raw = this.estimate(this.sound);
    const suggested = raw === undefined ? undefined : this.delayAtPlayout(raw + this.measuredMargin);
    if (this.applied !== undefined) {
      return { suggested: this.applied, message: 'Auto sync adjusted the ' + offsetLabel(this.applied) };
    }
    const message = suggested !== undefined ? 'Estimated ' + offsetLabel(suggested)
      : this.mouth.length < 25 ? 'Couldn’t track the lips clearly.'
      : 'Couldn’t find a consistent match between speech and lip movement.';
    return { suggested, message };
  }
}
