import { mod, scales, type Analysis, type Pitch } from './songAnalysis';

function targets(phrase:Pitch[], key:number, amount:number, tuning:number) {
  const scale = scales[key >= 12 ? 1 : 0];
  const smooth = phrase.map((frame,i) => {
    let sum = 0, weights = 0;
    // Average a stable note without drawing slides towards adjacent notes.
    for (let j = Math.max(0,i-4); j <= Math.min(phrase.length-1,i+4); j++) {
      const distance = Math.abs(phrase[j].midi-frame.midi);
      const weight = Math.max(0,1-distance/1.1) * (5-Math.abs(i-j)) * phrase[j].weight;
      sum += weight * phrase[j].midi;
      weights += weight;
    }
    return sum / weights;
  });
  let previous = -1;
  const ratios = smooth.map((note,i) => {
    let best = 100, target = note;
    for (let candidate = Math.floor(note)-2; candidate <= Math.ceil(note)+2; candidate++) {
      if (!scale.includes(mod(candidate-key,12))) continue;
      const distance = Math.abs(candidate + tuning - note) - (candidate === previous ? 0.16 : 0);
      if (distance < best) { target = candidate+tuning; best = distance; }
    }
    previous = Math.round(target-tuning);
    const vibrato = phrase[i].midi-note;
    const correction = (target-tuning-note - vibrato*amount*0.45) * amount;
    return 2 ** (Math.max(-1.45,Math.min(1.45,correction))/12);
  });
  return ratios.map((value,i) => (2*value + (ratios[i-1] ?? value) + (ratios[i+1] ?? value))/4);
}

// Pitch-synchronous overlap-add. Reuse whole periods of the actual voice at
// new spacing, leaving the recording length and the unvoiced consonants alone.
export function tuneVocal(input:Float32Array, rate:number, analysis:Analysis, key:number, strength:number) {
  if (!strength) return input;
  const output = input.slice();
  const amount = Math.min(1, Math.max(0,strength/100));
  let first = 0;
  const {pitches} = analysis;
  while (first < pitches.length) {
    let last = first+1;
    while (last < pitches.length && pitches[last].time-pitches[last-1].time < 0.048
      && Math.abs(pitches[last].midi-pitches[last-1].midi) < 3.5) last++;
    const phrase = pitches.slice(first,last);
    first = last;
    if (phrase.length < 4) continue;
    const ratios = targets(phrase,key,amount,analysis.info.tuning);
    const start = Math.round(rate*phrase[0].time);
    const end = Math.min(input.length,Math.round(rate*(phrase[phrase.length-1].time+0.025)));
    const hop = rate*(phrase[phrase.length-1].time-phrase[0].time)/(phrase.length-1);
    const index = (s:number) => Math.max(0,Math.min((s-start)/hop,phrase.length-1.00001));
    const period = (s:number) => {
      const f = index(s), i = Math.floor(f);
      const midi = phrase[i].midi + (phrase[i+1].midi-phrase[i].midi)*(f-i);
      return rate / (440 * 2**((midi-69)/12));
    };
    const marks:number[] = [];
    for (let s = start; s < end;) {
      marks.push(Math.round(s));
      s += period(s);
    }
    const sum = new Float32Array(end-start), weight = new Float32Array(end-start);
    let nearest = 0;
    for (let time = start; time < end;) {
      while (nearest+1 < marks.length && marks[nearest+1]-time <= time-marks[nearest]) nearest++;
      const src = marks[nearest], dst = Math.round(time);
      const radius = Math.round(period(src));
      for (let j = -radius; j <= radius; j++) {
        const pos = dst+j-start;
        if (pos < 0 || pos >= sum.length || src+j < start || src+j >= end) continue;
        const w = 0.5+0.5*Math.cos(Math.PI*j/radius);
        sum[pos] += w*input[src+j];
        weight[pos] += w;
      }
      const f = index(time), i = Math.floor(f);
      time += period(time) / (ratios[i]+(ratios[i+1]-ratios[i])*(f-i));
    }
    for (let j = 0; j < sum.length; j++) {
      const blend = Math.min(1, j/(rate*0.018), (sum.length-j-1)/(rate*0.018));
      if (weight[j] > 0.01) output[start+j] += blend*(sum[j]/weight[j]-input[start+j]);
    }
  }
  return output;
}
