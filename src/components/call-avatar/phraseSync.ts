import type { Sample } from './lipSync';

// Positive values here hold the picture. The speaker stays at native speed.
// Use only recent received speech, on the same clock as the mouth samples.
export const phraseStartMs = 140;

function agreement(levels: Sample[], mouth: Sample[], delay: number) {
  let i = 0, n = 0, count = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (const [at, a] of levels) {
    const t = at - delay;
    while (i + 1 < mouth.length && mouth[i + 1][0] < t) i++;
    const left = mouth[i], right = mouth[i + 1];
    if (!right || left[0] > t || right[0] - left[0] > 105) continue;
    const b = left[1] + (right[1] - left[1]) * (t - left[0]) / (right[0] - left[0]);
    const weight = Math.exp(-.5 * ((levels[levels.length - 1][0] - at - 200) / 480) ** 2);
    count++;
    n += weight;
    x += weight * a;
    y += weight * b;
    xx += weight * a * a;
    yy += weight * b * b;
    xy += weight * a * b;
  }
  const dx = n * xx - x * x, dy = n * yy - y * y;
  if (count < levels.length * .80 || dx < (.012 * n) ** 2 || dy < (.018 * n) ** 2) return -1;
  return (n * xy - x * y) / Math.sqrt(dx * dy);
}

export class PhraseSync {
  private mouth: Sample[] = [];
  private levels: Sample[] = [];
  private previous?: number;
  private lastVoice = -Infinity;
  private checkAt = 0;

  reset() {
    this.mouth = [];
    this.levels = [];
    this.previous = undefined;
    this.lastVoice = -Infinity;
    this.checkAt = 0;
  }

  opening(time: number, value: number) {
    if (!Number.isFinite(time) || !Number.isFinite(value) || value < 0 || time <= (this.mouth.at(-1)?.[0] ?? -Infinity)) return;
    this.mouth.push([time, value]);
    if (this.mouth.length > 64) this.mouth.shift();
  }

  level(time: number, value: number): number | undefined {
    const last = this.levels.at(-1)?.[0];
    if (!Number.isFinite(time) || !Number.isFinite(value) || value < 0 || (last !== undefined && time <= last)) return;
    if (last !== undefined && time - last > 120) this.reset();
    if (value > .003) {
      if (time - this.lastVoice > 700) {
        this.levels = [];
        this.previous = undefined;
      }
      this.lastVoice = time;
    }
    this.levels.push([time, Math.sqrt(value)]);
    while (this.levels[0][0] < time - 1200) this.levels.shift();
    if (time < this.checkAt || time - this.lastVoice > 180 || this.mouth.length < 10 ||
        time - this.levels[0][0] < 420 || time - this.mouth.at(-1)![0] > 150) return;
    this.checkAt = time + 48;
    // Look outside the usable range too. Reject competing syllables and
    // peaks at the boundary instead of clamping them to a large correction.
    const scores = [];
    for (let ms = -20; ms <= 300; ms += 10)
      scores.push({ ms, score: agreement(this.levels, this.mouth, ms) });
    const best = scores.reduce((a, b) => a.score > b.score ? a : b);
    const prior = this.previous;
    this.previous = undefined;
    if (best.ms < 60 || best.ms > 220 || best.score < .25 ||
        scores.some(s => Math.abs(s.ms - best.ms) >= 90 && s.score > best.score - .09)) return;
    // Broad or noisy peaks get a smaller vote than a sharp syllable match.
    let mass = 0, moment = 0;
    for (const {ms, score} of scores) {
      if (ms < 70 || ms > 210) continue;
      const weight = Math.exp((best.score > .85 ? 10 : 4) * score - .6 * ((ms - phraseStartMs) / 70) ** 2);
      mass += weight;
      moment += ms * weight;
    }
    const estimate = moment / mass;
    this.previous = estimate;
    if (prior !== undefined && Math.abs(prior - estimate) <= 30) return Math.round((prior + estimate) / 2);
  }
}
