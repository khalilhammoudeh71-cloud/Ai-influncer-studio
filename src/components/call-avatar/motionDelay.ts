import type { Sample } from './lipSync';
import { maxDelay } from './voiceDelay';
import { maxPictureDelay } from './pictureDelay';

// A smile can shift the baseline aperture for several seconds. For a
// manual check compare changes at two time scales, independent of the
// resting pose. No guesses across missing frames or at a stream boundary.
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

function movementPeak(voice: number[], face: number[], radius: number) {
  const changes = (values: number[]) => values.map((_, i) => values[i + radius] - values[i - radius]);
  const audio = changes(voice), lips = changes(face);
  const scores = [];
  for (let lag = -maxPictureDelay - 150; lag <= maxDelay + 150; lag += step) {
    const shift = lag / step;
    let aa = 0, bb = 0, ab = 0, count = 0;
    let weakest = 1;
    for (let part = 0; part < 3; part++) {
      const end = Math.floor(audio.length * (part + 1) / 3);
      let x = 0, y = 0, xy = 0, n = 0;
      for (let i = Math.floor(audio.length * part / 3); i < end; i++) {
        const a = audio[i], b = lips[i + shift];
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        x += a * a;
        y += b * b;
        xy += a * b;
        n++;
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
  return best.lag;
}

// This fallback is for the user's explicit measurement only. Never feed
// a weaker signal into the automatic controller or move either track.
export function motionDelay(sound: Sample[], mouth: Sample[]) {
  if (sound.length < 130 || mouth.length < 75) return;
  const start = sound[0][0], end = sound[sound.length - 1][0];
  if (!Number.isFinite(end - start) || end - start < 4500 || end - start > 15000) return;
  const voice = resample(sound, start, end).map(Math.sqrt);
  const face = resample(mouth, start, end);
  const short = movementPeak(voice, face, 6);
  if (short === undefined) return;
  const long = movementPeak(voice, face, 12);
  if (long === undefined || Math.abs(short - long) > 70) return;
  return Math.round((short + long) / (2 * step)) * step;
}
