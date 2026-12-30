import { enhanceVoice } from '../utils/voiceEnhancer';

function transform(size:number) {
  const cos = new Float64Array(size/2), sin = new Float64Array(size/2);
  const reversed = new Uint16Array(size);
  for (let i = 0; i < size/2; i++) {
    cos[i] = Math.cos(2 * Math.PI * i / size);
    sin[i] = Math.sin(2 * Math.PI * i / size);
  }
  for (let i = 1; i < size; i++) reversed[i] = (reversed[i>>1]>>1) | ((i&1) ? size>>1 : 0);
  return (re:Float64Array, im:Float64Array, inverse:boolean) => {
    for (let i = 0; i < size; i++) {
      const j = reversed[i];
      if (i >= j) continue;
      const r = re[i], v = im[i];
      re[i] = re[j]; im[i] = im[j]; re[j] = r; im[j] = v;
    }
    for (let width = 2; width <= size; width *= 2) {
      const half = width / 2, step = size / width;
      for (let start = 0; start < size; start += width) {
        for (let j = start, k = 0; j < start + half; j++, k += step) {
          const b = j+half, c = cos[k], s = inverse ? sin[k] : -sin[k];
          const real = re[b]*c - im[b]*s, imaginary = re[b]*s + im[b]*c;
          re[b] = re[j]-real; im[b] = im[j]-imaginary;
          re[j] += real; im[j] += imaginary;
        }
      }
    }
  };
}

// Estimate stationary room noise in the quieter frames. Cap subtraction when
// there's no actual quiet section so sustained singing isn't mistaken for hiss.
export function reduceRoomNoise(input:Float32Array, rate:number) {
  const size = rate > 28000 ? 1024 : 512;
  const hop = size/2, fft = transform(size);
  const weights = Float64Array.from({length:size}, (_,i) => Math.sin(Math.PI*(i+0.5)/size));
  const re = new Float64Array(size), im = new Float64Array(size);
  function read(start:number) {
    for (let i = 0; i < size; i++) re[i] = (input[start+i] ?? 0) * weights[i];
    im.fill(0);
    fft(re, im, false);
  }
  const frames:{start:number; power:number}[] = [];
  for (let start = 0; start + size <= input.length; start += Math.max(size, Math.floor(input.length/600))) {
    let power = 0;
    for (let i = 0; i < size; i++) power += input[start+i] ** 2;
    if (power/size > 1e-10) frames.push({start,power});
  }
  if (frames.length < 4) return input.slice();
  frames.sort((a,b) => a.power-b.power);
  const quiet = frames.slice(0, Math.max(2,Math.floor(frames.length*0.14)));
  const ratio = quiet[quiet.length-1].power / frames[Math.floor(frames.length*0.85)].power;
  const strength = 1.65 * Math.max(0.02, Math.min(1, 0.12/ratio));
  const noise = new Float64Array(hop+1);
  for (const frame of quiet) {
    read(frame.start);
    for (let j = 0; j <= hop; j++) noise[j] += (re[j]**2 + im[j]**2) * strength / quiet.length;
  }
  const output = new Float32Array(input.length);
  const gains = new Float64Array(hop+1).fill(1);
  for (let start = -hop; start < input.length; start += hop) {
    read(start);
    for (let j = 0; j <= hop; j++) {
      const power = re[j]**2 + im[j]**2;
      const gain = Math.max(0.1, 1 - noise[j] / (power + 0.33*noise[j] + 1e-14));
      gains[j] += (gain-gains[j]) * (gain > gains[j] ? 0.87 : 0.28);
    }
    for (let j = 0; j < size; j++) {
      const k = Math.min(j,size-j);
      const mask = 0.5 * gains[k] + 0.25 * (gains[Math.max(0,k-1)] + gains[Math.min(hop,k+1)]);
      re[j] *= mask;
      im[j] *= mask;
    }
    fft(re, im, true);
    for (let i = Math.max(0,-start); i < size && start+i < input.length; i++) {
      output[start+i] += re[i] * weights[i]/size;
    }
  }
  return output;
}

export function cleanSinging(input:Float32Array, rate:number) {
  const samples = enhanceVoice(reduceRoomNoise(input, rate), rate, [], {speaker:-1,strength:79,gainDb:0}).samples;
  // Tame sharp sibilants only when treble dominates. Leave normal vowels and
  // breath intact instead of rolling off the top of the whole performance.
  const pole = Math.exp(-2*Math.PI*4700/rate);
  const follow = 1/(0.004*rate);
  let low = 0, upper = 0, total = 0, reduction = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    low += (1-pole)*(x-low);
    const high = x-low;
    upper += follow*(high*high-upper);
    total += follow*(x*x-total);
    const target = Math.min(0.66,Math.max(0,4*(upper/(total+0.00015)-0.16)));
    reduction += (target-reduction)*(target > reduction ? follow : follow*0.12);
    samples[i] -= high*reduction;
  }
  return samples;
}
