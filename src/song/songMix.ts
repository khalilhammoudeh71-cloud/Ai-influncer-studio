import { analyzeSinging, type SongSettings } from './songAnalysis';
import { cleanSinging } from './cleanSinging';
import { arrange, type Stereo } from './instruments';
import { tuneVocal } from './vocalTuning';

const gain = (db:number) => 10**(db/20);

function space(rate:number, offset:number) {
  // Short pre-delay into four damped feedback paths, decorrelated across ears.
  const lines = [0.037,0.046,0.058,0.071].map(s => new Float32Array(Math.round((s+offset)*rate)));
  const filters = new Float32Array(lines.length);
  return (v:number,i:number) => {
    let out = 0;
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j], pos = i%line.length;
      const echo = line[pos];
      filters[j] += 0.36*(echo-filters[j]);
      line[pos] = v + filters[j]*0.63;
      out += echo * (j%2 ? 0.31 : -0.31);
    }
    return out;
  };
}

function limit(sample:number) {
  const magnitude = Math.abs(sample);
  return magnitude < 0.62 ? sample : Math.sign(sample)*(0.62+0.26*Math.tanh((magnitude-0.62)/0.26));
}

// A quiet, slightly detuned copy on each side thickens the lead. Read
// fractional delays from the vocal itself so the centre stays in sync.
function double(voice:Float32Array, rate:number, delay:number, speed:number) {
  let tone = 0;
  return (i:number) => {
    const time = i - rate*(delay + 0.0021*Math.sin(i*speed/rate));
    if (time < 0) return 0;
    const pos = Math.floor(time);
    const sample = voice[pos]+(time-pos)*(voice[pos+1]-voice[pos]);
    tone += 0.43*(sample-tone);
    return tone;
  };
}

function balance(voice:Float32Array, backing:Stereo, rate:number, options:SongSettings) {
  const out:Stereo = [new Float32Array(voice.length), new Float32Array(voice.length)];
  // Estimate active levels independently so different bands and microphone
  // gains leave similar headroom for the lead vocal.
  function activeLevel(samples:Float32Array) {
    let energy = 0, count = 0, peak = 0;
    for (let i = 0; i < samples.length; i += 8) peak = Math.max(peak,Math.abs(samples[i]));
    const threshold = peak * 0.045;
    for (let i = 0; i < samples.length; i += 8) {
      if (Math.abs(samples[i]) > threshold) { energy += samples[i]**2; count++; }
    }
    return Math.sqrt(energy / Math.max(1,count));
  }
  const leadGain = options.listen === 'Backing' ? 0 : gain(options.voice) * Math.min(4,0.165/Math.max(activeLevel(voice),0.001));
  const bandGain = options.listen === 'Vocals' ? 0 : gain(options.music) * Math.min(2,0.135/Math.max(activeLevel(backing[0]),0.001));
  const wet = options.reverb / 100;
  const width = options.doubling / 100 * leadGain;
  const dl = double(voice,rate,0.016,1.69), dr = double(voice,rate,0.026,2.12);
  const l = space(rate,0), r = space(rate,0.0047);
  let duck = 0;
  const release = 1/(0.18*rate), attack = 1/(0.012*rate);
  for (let i = 0; i < voice.length; i++) {
    const v = voice[i]*leadGain;
    const amount = Math.min(1, 8*Math.abs(v));
    duck += (amount-duck) * (amount > duck ? attack : release);
    const g = bandGain*(1-0.31*duck)*Math.min(1,(voice.length-i)/(0.45*rate),i/(0.008*rate));
    const a = backing[0][i]*g, b = backing[1][i]*g;
    const edge = Math.min(1,i/(0.004*rate),(voice.length-i)/(0.024*rate));
    out[0][i] = limit((v + (width ? width*dl(i) : 0) + a + wet*l(v+0.42*b,i))*edge);
    out[1][i] = limit((v + (width ? width*dr(i) : 0) + b + wet*r(v+0.42*a,i))*edge);
  }
  return out;
}

export function songSession(source:Float32Array, rate:number) {
  const cleaned = cleanSinging(source, rate);
  const analysis = analyzeSinging(cleaned, rate);
  let vocal:Float32Array = cleaned, vocalKey = '', bandKey = '';
  let band:Stereo;
  return {
    info: analysis.info,
    render(settings:SongSettings) {
      const {style,bpm,key,offset,instruments,cleanup,tuning} = settings;
      const nextVocal = JSON.stringify([key,cleanup,tuning]);
      const nextBand = JSON.stringify([style,bpm,key,offset,instruments,tuning]);
      if (vocalKey !== nextVocal) {
        vocal = tuneVocal(cleanup ? cleaned : source, rate, analysis, key ?? analysis.info.key, tuning);
        vocalKey = nextVocal;
      }
      if (bandKey !== nextBand) {
        band = arrange(analysis, settings, source.length, rate);
        bandKey = nextBand;
      }
      return balance(vocal, band, rate, settings);
    },
  };
}
