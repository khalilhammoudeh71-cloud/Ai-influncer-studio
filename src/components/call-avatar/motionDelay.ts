import type { Sample } from './lipSync';
import { maxDelay } from './voiceDelay';
import { maxPictureDelay } from './pictureDelay';

// A smile can shift the baseline aperture for several seconds. Compare
// aperture changes across several time scales. Do not interpolate through
// tracking gaps or beyond stream boundaries.
const step = 10;
function resample(samples: Sample[], start: number, end: number) {
  const values: number[] = [];
  let i = 0;
  for (let t = start; t <= end; t += step) {
    while (samples[i + 1] && samples[i + 1][0] < t) i++;
    const [left, a] = samples[i], next = samples[i + 1];
    if (!next || t < left || next[0] <= left || next[0] - left > 100) values.push(NaN);
    else values.push(a + (next[1] - a) * (t - left) / (next[0] - left));
  }
  return values;
}

// Trim only the silent ends of the audio. Intervening pauses and the
// absolute times of earlier/later video frames still carry useful evidence.
function alignedSamples(sound: Sample[], mouth: Sample[]) {
  if (sound.length < 130 || mouth.length < 75) return;
  const speech = sound.filter(([, rms]) => rms > .004);
  if (speech.length < 80) return;
  const start = Math.max(sound[0][0], speech[0][0] - 150);
  const end = Math.min(sound[sound.length - 1][0], speech[speech.length - 1][0] + 150);
  if (!Number.isFinite(end - start) || end - start < 4500 || end - start > 15000) return;
  const pad = maxPictureDelay + 150;
  return { audio: resample(sound, start, end),
    lips: resample(mouth, start - pad, end + maxDelay + 150), pad: pad / step };
}

type Signals = NonNullable<ReturnType<typeof alignedSamples>>;

function peak({ audio, lips, pad }: Signals, radius: number) {
  if (radius) {
    const changes = (values: number[]) => values.map((_, i) => values[i + radius] - values[i - radius]);
    audio = changes(audio);
    lips = changes(lips);
  }
  const scores = [];
  for (let lag = -maxPictureDelay - 150; lag <= maxDelay + 150; lag += step) {
    const shift = lag / step + pad;
    let aa = 0, bb = 0, ab = 0, count = 0;
    let weakest = 1;
    for (let part = 0; part < 3; part++) {
      const end = Math.floor(audio.length * (part + 1) / 3);
      let x = 0, y = 0, xy = 0, n = 0, sx = 0, sy = 0;
      for (let i = Math.floor(audio.length * part / 3); i < end; i++) {
        const a = audio[i], b = lips[i + shift];
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        sx += a;
        sy += b;
        x += a * a;
        y += b * b;
        xy += a * b;
        n++;
      }
      // Remove the resting aperture separately in each section.
      if (!radius && n) {
        x -= sx * sx / n;
        y -= sy * sy / n;
        xy -= sx * sy / n;
      }
      // Each third needs real speech and visible movement.
      if (n < 60 || x < .02 ** 2 * n || y < .01 ** 2 * n) weakest = -1;
      else weakest = Math.min(weakest, xy / Math.sqrt(x * y));
      aa += x;
      bb += y;
      ab += xy;
      count += n;
    }
    if (count >= audio.length * .75 && aa && bb)
      scores.push({ lag, score: ab / Math.sqrt(aa * bb), weakest });
  }
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];
  if (!best || best.score < .32 || best.weakest < .18 ||
      best.lag < -maxPictureDelay || best.lag > maxDelay) return;
  if (scores.some(s => Math.abs(s.lag - best.lag) > 150 && s.score > best.score - .08)) return;
  return best;
}

function agreed(a: ReturnType<typeof peak>, b: ReturnType<typeof peak>) {
  if (!a || !b || Math.abs(a.lag - b.lag) > 70) return;
  return Math.round((a.lag + b.lag) / (2 * step)) * step;
}

// Adaptive playback needs agreement between how open the mouth is and
// when it moves. A smile that grows louder with the voice isn't enough.
export function speechAgreement(sound: Sample[], mouth: Sample[]) {
  const signals = alignedSamples(sound, mouth);
  if (!signals) return;
  signals.audio = signals.audio.map(v => v ** .38);
  const level = peak(signals, 0);
  if (!level) return;
  const motion = peak(signals, 15);
  // At least one strong peak, supported by a distinct peak in the other
  // signal. Reject competing syllables, including beyond the slider limits.
  if (!motion || Math.max(level.score, motion.score) < .45) return;
  return agreed(level, motion);
}

// Changes alone are for the user's explicit measurement only.
export function motionDelay(sound: Sample[], mouth: Sample[]) {
  const signals = alignedSamples(sound, mouth);
  if (!signals) return;
  signals.audio = signals.audio.map(Math.sqrt);
  // Short consonant transitions, syllables and slower vowels do not all
  // survive a low frame rate. Require two distinct scales to agree, and
  // reject a third peak that contradicts them.
  const short = peak(signals, 6);
  const medium = peak(signals, 12);
  const long = peak(signals, 18);
  const votes = [short, medium, long].filter(v => v !== undefined);
  if (votes.length < 2 || Math.max(...votes.map(v => v.lag)) - Math.min(...votes.map(v => v.lag)) > 70) return;
  // Beyond half a second require all three. Partial overlap with the next
  // phrase can otherwise look like a large voice lead.
  if (votes.length < 3 && votes.some(v => v.lag > 500)) return;
  return Math.round(votes.reduce((sum, v) => sum + v.lag, 0) / (votes.length * step)) * step;
}
