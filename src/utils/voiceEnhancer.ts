import { speakerWindows, type SpeakerTrack } from '../../shared/voiceIsolation';

export type VoiceMix = { speaker: number; strength: number; gainDb: number };
export const DEFAULT_VOICE_MIX: VoiceMix = {speaker: 0, strength: 75, gainDb: 0};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const amplitude = (db: number) => 10 ** (db / 20);

// Keep the timeline intact. Everything outside the selected phrases is silence.
function focus(samples: Float32Array, rate: number, tracks: SpeakerTrack[], speaker: number) {
  const phrases = speakerWindows(tracks, speaker);
  if (!phrases.length) return;
  let previous = 0;
  for (const {start, end} of phrases) {
    const from = Math.min(samples.length, Math.round(start * rate));
    const to = Math.min(samples.length, Math.round(end * rate));
    samples.fill(0, previous, from);
    const fade = Math.min(Math.round(rate * 0.012), Math.floor((to - from) / 2));
    for (let j = 0; j < fade; j++) {
      const weight = 0.5 - 0.5 * Math.cos(Math.PI * j / fade);
      samples[from + j] *= weight;
      samples[to - j - 1] *= weight;
    }
    previous = to;
  }
  samples.fill(0, previous);
}

// A first-order high pass removes handling rumble. A small, broad presence
// boost around 3 kHz helps consonants without boosting the entire noise floor.
function clarity(samples: Float32Array, rate: number, amount: number) {
  const pole = Math.exp(-2 * Math.PI * 76 / rate);
  const omega = 2 * Math.PI * Math.min(rate * 0.35, 3000) / rate;
  const a = Math.sin(omega) / 1.7;
  const b = 2 * Math.cos(omega) / (1 + a);
  const c = (1 - a) / (1 + a);
  const d = a / (1 + a);
  let low = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    low = pole * low + (1 - pole) * samples[i];
    const x = samples[i] - amount * low;
    const y = d * (x - x2) + b * y1 - c * y2;
    samples[i] = x + 0.32 * amount * y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
}

export function enhanceVoice(input: Float32Array, rate: number, tracks: SpeakerTrack[], mix: VoiceMix) {
  const samples = input.slice();
  const amount = clamp(mix.strength / 100, 0, 1);
  if (amount) clarity(samples, rate, amount);
  if (mix.speaker >= 0) focus(samples, rate, tracks, mix.speaker);

  // Estimate speech level on active 20 ms blocks. Long muted sections must
  // never increase makeup gain. Don't amplify near silence or isolated clicks.
  const block = Math.round(rate * 0.02);
  const levels = new Float32Array(Math.ceil(samples.length / block));
  let maxLevel = 0;
  for (let j = 0; j < levels.length; j++) {
    const start = j * block, end = Math.min(start + block, samples.length);
    let energy = 0;
    for (let i = start; i < end; i++) energy += samples[i] * samples[i];
    levels[j] = Math.sqrt(energy / (end - start));
    maxLevel = Math.max(maxLevel, levels[j]);
  }
  const floor = Math.max(0.0008, maxLevel * 0.08);
  let energy = 0, count = 0;
  for (const level of levels) {
    if (level >= floor) { energy += level * level; count++; }
  }
  const reference = count ? Math.sqrt(energy / count) : 0;
  const makeup = count >= 4 ? clamp(0.13 / reference, 0.35, 12) ** amount : 1;
  const trim = amplitude(clamp(mix.gainDb, -12, 6));
  const ceiling = amplitude(-1);
  const knee = 0.68;
  let gain = 1, peak = 0;
  for (let j = 0; j < levels.length; j++) {
    // Look ahead one block for transients. Smooth expansion in pauses and
    // compression on louder syllables avoid clicks and abrupt gain changes.
    const rms = Math.max(levels[j], levels[j+1] ?? 0);
    const target = rms < floor * 0.25 ? 0.16
      : clamp((reference / Math.max(rms, floor)) ** 0.4, 0.45, 1.7);
    const next = gain + (target ** amount - gain) * (target < gain ? 0.8 : 0.32);
    const start = j * block, end = Math.min(start + block, samples.length);
    for (let i = start; i < end; i++) {
      const x = samples[i] * (gain + (next - gain) * (i - start) / block) * makeup * trim;
      const mag = Math.abs(x);
      samples[i] = mag <= knee ? x : Math.sign(x) * (knee + (ceiling - knee) * Math.tanh((mag - knee) / (ceiling - knee)));
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    gain = next;
  }
  return { samples, peak };
}
