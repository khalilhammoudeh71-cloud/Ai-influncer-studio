import type { Turn } from '../../shared/conversation';

export const sampleRate = 48000;
export const fps = 24;
export const formats = { '9:16': [720, 1280], '16:9': [1280, 720], '1:1': [960, 960] } as const;
export type Format = keyof typeof formats;
export type Camera = 'Director' | 'Split screen' | 'Speaker';
export type Cue = Turn & { start: number; end: number };
export type Timeline = { cues: Cue[]; duration: number; samples: number };
const gap = { quick: 0.025, flow: 0.18, pause: 0.65, interrupt: -0.32 };

// Work in whole samples, with a shared origin for each speaker and the final mix.
export function planScene(lines: Turn[], lengths: number[], castSize: number): Timeline {
  if (!lines.length || lengths.length !== lines.length) throw Error('Complete the dialogue first.');
  const lastEnd = Array(castSize).fill(0);
  let end = 0,
    lastStart = 0;
  const cues = lines.map((line, i) => {
    const { speaker, timing } = line;
    if (!Number.isInteger(speaker) || speaker < 0 || speaker >= castSize || !line.text.trim())
      throw Error('Check line ' + (i + 1) + '.');
    if (!Number.isInteger(lengths[i]) || lengths[i] <= 0) throw Error('No audio on line ' + (i + 1) + '.');
    // Interruptions can overlap another voice, never the same speaker or the entire prior turn.
    const start =
      i === 0
        ? Math.round(0.25 * sampleRate)
        : Math.max(
            end + Math.round(gap[timing] * sampleRate),
            lastEnd[speaker],
            lastStart + Math.floor((end - lastStart) / 2)
          );
    const stop = start + lengths[i];
    lastEnd[speaker] = stop;
    end = Math.max(end, stop);
    lastStart = start;
    return { ...line, start: start / sampleRate, end: stop / sampleRate };
  });
  if (lastEnd.includes(0)) throw Error('Give each speaker a line.');
  const frames = Math.ceil((end / sampleRate + 0.35) * fps);
  return { cues, duration: frames / fps, samples: frames * (sampleRate / fps) };
}

export function mixSamples(plan: Timeline, takes: Float32Array[], speaker?: number) {
  const output = new Float32Array(plan.samples);
  let peak = 1;
  plan.cues.forEach((cue, i) => {
    if (speaker !== undefined && speaker !== cue.speaker) return;
    const offset = Math.round(cue.start * sampleRate);
    const take = takes[i];
    for (let j = 0; j < take.length; j++) {
      output[offset + j] += take[j];
      peak = Math.max(peak, Math.abs(output[offset + j]));
    }
  });
  if (peak > 1) for (let i = 0; i < output.length; i++) output[i] /= peak;
  return output;
}

export function frameAt(plan: Timeline, t: number, camera: Camera) {
  let index = 0;
  while (index + 1 < plan.cues.length && plan.cues[index + 1].start <= t) index++;
  const cue = plan.cues[index],
    next = plan.cues[index + 1];
  const overlap = index > 0 && t < plan.cues[index - 1].end;
  const split =
    camera === 'Split screen' || (camera === 'Director' && (t < 0.9 || overlap || t >= plan.duration - 0.32));
  // A short cutaway to the next listener before their reply.
  const reaction =
    camera === 'Director' &&
    next &&
    next.speaker !== cue.speaker &&
    next.start - cue.start > 2.1 &&
    next.start - t < 0.55 &&
    index % 2 === 0;
  return { index, speaker: cue.speaker, focus: split ? null : reaction ? next.speaker : cue.speaker };
}

export function panel(count: number, i: number, w: number, h: number) {
  const columns = count === 1 || (count === 2 && h > w) ? 1 : 2;
  const rows = Math.ceil(count / columns);
  const row = Math.floor(i / columns);
  const cellWidth = w / Math.min(columns, count - row * columns);
  return { x: (i % columns) * cellWidth, y: (row * h) / rows, w: cellWidth, h: h / rows };
}
