// Work in pitch classes and beats. The backing uses a harmonic summary of
// each phrase, never a transcription or replacement of the sung lead.
export const NOTES = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const keyName = (key:number) => NOTES[key % 12] + (key >= 12 ? ' minor' : ' major');
export const STYLES = ['Acoustic','Pop','R&B','Dance','Cinematic','Lo-fi'] as const;
export type Style = typeof STYLES[number];
export const INSTRUMENTS = ['Piano','Electric keys','Guitar','Strings','Synth','Bass','Drums'] as const;
export type Instrument = typeof INSTRUMENTS[number];
export const BANDS: Record<Style, Instrument[]> = {
  Acoustic:['Guitar','Bass','Drums'],
  Pop:['Piano','Synth','Bass','Drums'],
  'R&B':['Electric keys','Strings','Bass','Drums'],
  Dance:['Synth','Piano','Bass','Drums'],
  Cinematic:['Piano','Strings','Bass'],
  'Lo-fi':['Electric keys','Guitar','Bass','Drums'],
};
export type SongSettings = {
  style: Style | 'Auto'; instruments: Instrument[] | null;
  bpm: number | null; key: number | null; offset: number;
  cleanup: boolean; tuning: number; doubling: number; reverb: number; voice: number; music: number;
  listen: 'Song' | 'Vocals' | 'Backing';
};
export const DEFAULT_SONG: SongSettings = {
  style:'Auto', instruments:null, bpm:null, key:null, offset:0,
  cleanup:true, tuning:75, doubling:18, reverb:22, voice:0, music:0, listen:'Song',
};
export type SongInfo = {
  key: number; bpm: number; style: Style; tuning: number; first: number;
  freeTime: boolean; uncertainKey: boolean;
};
export type Pitch = {time:number; note:number; weight:number; midi:number};
type Onset = {time:number; weight:number};
export type Analysis = {info:SongInfo; pitches:Pitch[]; onsets:Onset[]; duration:number};
export const mod = (v:number, n:number) => ((v % n) + n) % n;
const TAU = Math.PI * 2;

// YIN cumulative mean normalized difference, evaluated on a downsampled
// signal. Parabolic interpolation avoids quantising notes to integer lags.
function fundamental(x: Float32Array, i:number, rate:number, difference:Float32Array) {
  const size = difference.length - 1;
  let sum = 0, older = 0, previous = 0;
  for (let lag = 1; lag <= size; lag++) {
    let delta = 0;
    for (let j = i; j < i+size; j++) {
      const diff = x[j] - x[j+lag];
      delta += diff*diff;
    }
    sum += delta;
    difference[lag] = sum > 0 ? lag * delta / sum : 1;
    const p = lag - 1;
    if (p >= Math.max(3,rate/1150) && difference[p] < 0.24 && previous <= older && previous <= delta) {
      // Interpolate the raw minimum. Normalization skews the parabola for high voices.
      const period = p + (older-delta) / Math.max(1e-12, 2*(older+delta-2*previous));
      return 69 + 12 * Math.log2(rate / (period * 440));
    }
    older = previous;
    previous = delta;
  }
  return null;
}

function estimatePulse(onsets:Onset[]) {
  if (onsets.length < 4) return {bpm:84, freeTime:true};
  let best = -1, bpm = 84;
  const weight = onsets.reduce((sum, event) => sum + event.weight, 0);
  // Test phase agreement in short windows so expressive timing doesn't
  // cancel out evidence across different parts of a performance.
  for (let tempo = 62; tempo <= 168; tempo++) {
    let score = 0, x = 0, y = 0, x2 = 0, y2 = 0, start = 0;
    const strength = () => Math.hypot(x, y) + 0.34 * Math.hypot(x2, y2);
    for (const event of onsets) {
      if (event.time - start > 10) {
        score += strength();
        x = y = x2 = y2 = 0;
        start = event.time;
      }
      const phase = TAU * event.time * tempo / 60;
      const cos = Math.cos(phase), sin = Math.sin(phase);
      x += cos * event.weight; y += sin * event.weight;
      x2 += (2*cos*cos-1) * event.weight; y2 += 2*sin*cos * event.weight;
    }
    score = (score + strength()) / weight - 0.15 * Math.abs(Math.log2(tempo / 94));
    if (score > best) { best = score; bpm = tempo; }
  }
  return {bpm, freeTime:best < 0.5};
}

export const scales = [[0,2,4,5,7,9,11], [0,2,3,5,7,8,10]];
function estimateKey(pitches:Pitch[]) {
  let x = 0, y = 0;
  for (const p of pitches) {
    x += Math.cos(TAU * p.note) * p.weight;
    y += Math.sin(TAU * p.note) * p.weight;
  }
  const tuning = Math.atan2(y,x) / TAU;
  const histogram = new Float64Array(12);
  for (const p of pitches) {
    p.note = mod(Math.round(p.note - tuning), 12);
    histogram[p.note] += p.weight;
  }
  const max = Math.max(...histogram);
  const scores = Array.from({length:24}, (_,key) => {
    const scale = scales[key >= 12 ? 1 : 0];
    let score = 0;
    for (let i = 0; i < 12; i++) {
      const degree = scale.indexOf(i);
      score += histogram[(key+i)%12] * (degree < 0 ? -1.3 : [1.4,0.65,1,0.76,1.06,0.72,0.46][degree]);
    }
    if (pitches[pitches.length-1].note === key % 12) score += 0.22 * max;
    return {key,score};
  }).sort((a,b) => b.score-a.score);
  return {tuning, key:scores[0].key, uncertainKey:histogram.filter(n => n > max * 0.1).length < 3 ||
    scores[0].score - scores[1].score < max * 0.06};
}

export function analyzeSinging(data:Float32Array, rate:number): Analysis {
  const stride = Math.max(1,Math.floor(rate / 5600)), hz = rate / stride;
  const x = new Float32Array(Math.floor(data.length / stride));
  let low = 0;
  for (let i = 0; i < x.length; i++) {
    let sum = 0;
    for (let j = 0; j < stride; j++) sum += data[i*stride+j];
    low += 0.065 * (sum/stride - low);
    x[i] = sum/stride - low;
  }
  const hop = Math.round(hz * 0.025);
  const difference = new Float32Array(Math.ceil(hz / 62) + 2);
  const energies: number[] = [];
  let peak = 0;
  for (let start = 0; start + 2*difference.length < x.length; start += hop) {
    let power = 0;
    for (let i = 0; i < hop; i++) power += x[start+i] ** 2;
    const level = Math.sqrt(power / hop);
    peak = Math.max(level, peak);
    energies.push(level);
  }
  const pitches:Pitch[] = [], onsets:Onset[] = [];
  const floor = Math.max(0.0005, peak * 0.033);
  for (let i = 0; i < energies.length; i++) {
    const level = energies[i];
    if (level < floor) continue;
    const time = i * hop / hz;
    const note = fundamental(x, i*hop, hz, difference);
    if (note === null) continue;
    const prev = pitches[pitches.length-1];
    const weight = Math.sqrt(level / peak);
    const rise = level / Math.max(floor, energies[i-2] || 0);
    const gap = !prev || time - prev.time > 0.085;
    if ((gap || rise > 1.65 || Math.abs(note - prev.note) > 1.35)
      && (!onsets.length || time - onsets[onsets.length-1].time > 0.155)) {
      onsets.push({time, weight:weight * (gap ? 1.25 : 1)});
    }
    pitches.push({time, note, weight, midi:note});
  }
  if (pitches.length < 12) throw new Error('No clear singing detected. Try a take with a louder vocal and less background sound.');
  const pulse = estimatePulse(onsets);
  const key = estimateKey(pitches);
  const style:Style = pulse.freeTime ? 'Cinematic' : pulse.bpm >= 124 ? 'Dance'
    : pulse.bpm >= 100 ? 'Pop' : pulse.bpm < 77 ? 'Lo-fi' : key.key >= 12 ? 'R&B' : 'Acoustic';
  return {pitches, onsets, duration:data.length / rate, info:{...pulse, ...key, style, first:pitches[0].time}};
}

export type Chord = {start:number; beat:number; notes:number[]; energy:number};
export function planChords(analysis:Analysis, settings: SongSettings): Chord[] {
  const {info, pitches, onsets, duration} = analysis;
  const key = settings.key ?? info.key;
  const beat = 60 / (settings.bpm ?? info.bpm);
  const scale = scales[key >= 12 ? 1 : 0];
  const triads = [0,1,2,3,4,5,6].map(root => [0,2,4].map(step =>
    key % 12 + scale[(root+step)%7] + (root+step >= 7 ? 12 : 0)
  )).filter(notes => notes[2] - notes[0] === 7);
  const blocks:{start:number; scores:number[]; energy:number}[] = [];
  let cursor = 0, event = 0, time = Math.min(duration - 0.25, info.first + settings.offset/1000);
  while (time < duration) {
    let end = time + beat*2;
    if (!settings.bpm) {
      while (event < onsets.length && onsets[event].time + settings.offset/1000 < end - beat*0.22) event++;
      const shift = onsets[event]?.time + settings.offset/1000 - end;
      if (Math.abs(shift) < beat*0.22) end += shift * 0.6;
    }
    const weights = new Float64Array(12);
    let total = 0;
    while (cursor < pitches.length && pitches[cursor].time < end) {
      const p = pitches[cursor++];
      const w = p.weight * (p.time - time < beat * 0.4 ? 1.4 : 1);
      weights[p.note] += w;
      total += w;
    }
    const scores = triads.map(notes => {
      const root = notes[0] % 12, third = notes[1] % 12, fifth = notes[2] % 12;
      const clash = weights[(root+1)%12] + weights[(third+1)%12] + weights[(fifth+1)%12];
      return (weights[root] * 1.08 + weights[third] + weights[fifth] - clash * 0.28) / Math.max(1,total);
    });
    blocks.push({start:time, scores, energy: Math.min(1, total / (beat*40))});
    time = end;
  }
  // Dynamic programming rewards sustained harmony across weak beats and
  // changes at bar boundaries, without forcing a fixed four-chord loop.
  const path:number[][] = [];
  let scores:number[] = triads.map((_,i) => i === 0 ? 0.24 : 0);
  for (const block of blocks) {
    const parents:number[] = [];
    scores = block.scores.map((match,i) => {
      const previous = scores.map((score,j) => score - (i === j ? 0 : path.length % 2 ? 0.32 : 0.09));
      const high = Math.max(...previous);
      parents.push(previous.indexOf(high));
      return high + match;
    });
    path.push(parents);
  }
  let best = scores.indexOf(Math.max(...scores));
  const result:Chord[] = [];
  for (let i = blocks.length-1; i >= 0; i--) {
    const {start, energy} = blocks[i];
    result.push({start, beat:blocks[i+1] ? (blocks[i+1].start-start)/2 : beat, notes:triads[best], energy});
    best = path[i][best];
  }
  return result.reverse();
}
