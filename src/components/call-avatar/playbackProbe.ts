import type { Sample } from './lipSync';
import { maxDelay } from './voiceDelay';

// Observe the same returned audio on both sides of Studio's playback graph.
// Store only 5 ms energy bins on the context clock for one short check.
// A missing packet stays a hole. Silence and missing data are different.
const step = 5;
export function packetEnergy(bins: number[], wave: Float32Array, rate: number, end: number) {
  const size = rate * step / 1000;
  const start = end - wave.length;
  for (let i = Math.max(bins.length, Math.ceil(start / size)); i < Math.floor(end / size); i++) {
    const left = Math.round(i * size) - start, right = Math.round((i+1) * size) - start;
    let sum = 0;
    for (let j = left; j < right; j++) sum += wave[j] ** 2;
    bins[i] = Math.sqrt(sum / (right - left));
  }
}

// The setting is deliberately not an input. Compare two non-overlapping
// portions of the waveform and reject equally plausible, periodic matches.
function match(input: number[], output: number[], first: number, end: number) {
  const scores: number[] = [];
  for (let d = 0; d <= maxDelay / step; d++) {
    let dot = 0, xx = 0, yy = 0, voiced = 0;
    for (let i = Math.max(first,d); i < end; i++) {
      const x = input[i-d], y = output[i];
      if (x === undefined || y === undefined) continue;
      if (x > .004 && y > .004) voiced++;
      dot += x*y;
      xx += x*x;
      yy += y*y;
    }
    scores[d] = voiced >= 50 ? dot / Math.sqrt(xx*yy) : 0;
  }
  const peak = Math.max(...scores), index = scores.indexOf(peak);
  // Adjacent bins can belong to the same broad syllable. Reject a
  // plateau at 10 ms or a competing peak beyond 20 ms.
  if (peak < .97 || scores.some((s,i) => Math.abs(i-index) >= 2 &&
      peak-s < (Math.abs(i-index) > 4 ? .03 : .003))) return;
  return index * step;
}

export function compareAudio(input: number[], output: number[]) {
  const voiced: number[] = [];
  output.forEach((value,i) => { if (value > .004) voiced.push(i); });
  if (voiced.length < 150 || voiced[voiced.length-1]-voiced[0] < 200) return;
  const mid = voiced[Math.floor(voiced.length / 2)];
  const first = match(input, output, 0, mid);
  if (first === undefined) return;
  const last = match(input, output, mid, output.length);
  if (last !== undefined && Math.abs(first - last) <= step) return Math.round((first+last)/2);
}

function median(times: number[]) {
  if (times.length < 5) return;
  const sorted = times.slice().sort((a,b) => a-b);
  return Math.round(sorted[Math.floor(times.length/2)]);
}

export function summarizePlayback(input: number[], output: number[], mouth: Sample[], queue: number[],
                                  paintedAt?: (at: number) => number | undefined) {
  const frames: number[] = [];
  if (paintedAt) {
    for (const [at] of mouth) {
      const time = paintedAt(at);
      if (time !== undefined && time >= at) frames.push(time-at);
    }
  }
  return {
    audioMs: compareAudio(input, output),
    videoMs: paintedAt ? median(frames) : 0,
    queueMs: median(queue),
  };
}

export type PlaybackReport = ReturnType<typeof summarizePlayback> & {
  incoming: string;
  native: boolean;
  applied: number;
};
