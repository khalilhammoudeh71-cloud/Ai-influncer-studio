import { BANDS, mod, planChords, type Analysis, type Instrument, type SongSettings } from './songAnalysis';

const tau = 2 * Math.PI;
type Sound = Exclude<Instrument,'Drums'> | 'kick' | 'snare' | 'hat';
export type Stereo = [Float32Array, Float32Array];

function randomSource() {
  let seed = 92119;
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
}

// Render each instrument/pitch once per arrangement. Use short, lightly
// detuned partials at the attack and longer fundamentals for the decay.
function renderNote(sound:Sound, hz:number, rate:number, random:()=>number) {
  const duration = sound === 'hat' ? 0.16 : sound === 'kick' || sound === 'snare' ? 0.48
    : sound === 'Bass' ? 2 : sound === 'Guitar' ? 2.5 : 3;
  const result = new Float32Array(Math.ceil(rate * duration));
  let low = 0, previous = 0;
  for (let i = 0; i < result.length; i++) {
    const t = i / rate;
    const phase = tau * hz * t;
    const noise = random() * 2;
    low += 0.32*(noise-low);
    const bright = noise - previous;
    previous = noise;
    let v = 0;
    switch (sound) {
      case 'kick':
        v = Math.sin(tau*(51*t + 2.8*(1-Math.exp(-46*t)))) * Math.exp(-10*t) + 0.1*noise*Math.exp(-260*t);
        break;
      case 'hat':
        v = (0.44*bright + 0.12*Math.sin(tau*6430*t)) * Math.exp(-38*t);
        break;
      case 'snare':
        v = 0.46*Math.sin(tau*187*t)*Math.exp(-29*t) + (noise-low)*Math.exp(-18*t)*0.64 + 0.24*low*Math.exp(-12*t);
        break;
      case 'Bass':
        v = (0.8*Math.sin(phase)+0.24*Math.sin(2*phase)+0.14*Math.sin(3*phase)*Math.exp(-9*t))
          * Math.exp(-1.65*t) * Math.min(1,t*115);
        break;
      case 'Piano':
        v = (0.48*Math.sin(phase)+0.36*Math.sin(phase*1.0015)) * Math.exp(-1.6*t)
          + 0.39*Math.sin(2.001*phase)*Math.exp(-2.2*t)
          + 0.21*Math.sin(3.004*phase)*Math.exp(-3.8*t)
          + 0.13*Math.sin(4.009*phase)*Math.exp(-6*t)
          + 0.09*(Math.sin(6.03*phase)+low)*Math.exp(-21*t);
        v *= Math.min(1, t*340);
        break;
      case 'Electric keys':
        v = (Math.sin(phase + Math.sin(phase*2.003)*0.78*Math.exp(-4*t)) * 0.8
          + 0.21*Math.sin(phase*1.003) + 0.12*Math.sin(phase*7.01)*Math.exp(-15*t))
          * Math.exp(-1.45*t) * Math.min(1,t*175) * (0.95+0.05*Math.sin(t*29));
        break;
      case 'Guitar':
        v = (0.76*Math.sin(phase)+0.32*Math.sin(2*phase+0.35)*Math.exp(-1.5*t)
          + 0.22*Math.sin(phase*3.001)*Math.exp(-4*t)
          + 0.14*(Math.sin(phase*5.002)+Math.sin(phase*6.003))*Math.exp(-10*t)
          + 0.21*low*Math.exp(-51*t)) * Math.exp(-2.46*t) * Math.min(1,t*650);
        break;
      case 'Strings': {
        const vibrato = 0.19*Math.sin(31*t);
        const a = phase*0.997+vibrato, b = phase*1.003-vibrato;
        v = (0.42*(Math.sin(a)+Math.sin(b)) + 0.24*Math.sin(phase)
          + 0.18*(Math.sin(2*a)+Math.sin(2*b)) + 0.13*Math.sin(phase*3)
          + 0.075*Math.sin(phase*4) + 0.042*Math.sin(phase*5)+0.015*low)
          * (1-Math.exp(-8*t)) * (0.9+0.1*Math.sin(t*4));
        break;
      }
      case 'Synth':
        v = (Math.sin(phase) + 0.45*Math.sin(phase*1.004)
          + (0.38*Math.sin(phase*2)+0.19*Math.sin(phase*3))*Math.exp(-4*t))
          * 0.58 * Math.exp(-0.7*t)*Math.min(1,t*66);
        break;
    }
    result[i] = v * Math.min(1, (result.length-i) / (rate*0.03));
  }
  return result;
}

export function arrange(analysis:Analysis, settings:SongSettings, length:number, rate:number):Stereo {
  const random = randomSource();
  const {style:autoStyle} = analysis.info;
  const tuning = analysis.info.tuning * (1 - settings.tuning / 100);
  const style = settings.style === 'Auto' ? autoStyle : settings.style;
  const instruments = new Set(settings.instruments ?? BANDS[style]);
  const chords = planChords(analysis, settings);
  const cache = new Map<string,Float32Array>();
  const left = new Float32Array(length), right = new Float32Array(length);
  const dance = style === 'Dance', acoustic = style === 'Acoustic', film = style === 'Cinematic';
  const soft = style === 'R&B' || style === 'Lo-fi';
  const swing = soft ? 0.078 : acoustic ? 0.027 : 0;
  const play = (sound:Sound, midi:number, at:number, duration:number, velocity:number, pan:number) => {
    const start = Math.round((at + (dance ? 0 : random()*0.011)) * rate);
    if (start >= length || velocity <= 0) return;
    const key = sound + midi;
    let sample = cache.get(key);
    if (!sample) {
      sample = renderNote(sound, 440 * 2**((midi-69+tuning)/12), rate, random);
      cache.set(key,sample);
    }
    const size = Math.min(sample.length, Math.floor(duration * rate));
    const release = Math.max(1, Math.min(rate*(sound === 'Strings' ? 0.32 : 0.075), size/3));
    const amp = velocity * (1+0.11*random());
    const gl = amp*Math.sqrt(1-pan), gr = amp*Math.sqrt(1+pan);
    for (let i = Math.max(0,-start); i < size && start+i < length; i++) {
      const s = sample[i]*Math.min(1,(size-i)/release);
      left[start+i] += s*gl;
      right[start+i] += s*gr;
    }
  };
  const tonal = [...instruments].some(name => name !== 'Drums' && name !== 'Bass');
  chords.forEach(({start,beat,notes,energy}, index) => {
    const second = index%2 === 1;
    const bar = Math.floor(index/2);
    const last = index === chords.length - 1;
    const lift = Math.floor(bar/4)%2 === 1;
    const intro = chords.length >= 8 && bar === 0 && tonal;
    const intensity = (intro ? 0.8 : lift ? 1.1 : 1) * (0.79 + 0.21*energy);
    const bass = 34 + mod(notes[0]-34,12);
    const chord = notes.map(n => 53 + mod(n-53,12)).sort((a,b) => a-b);
    const pulse = (b:number) => start+beat*b;
    const hit = (instrument:Sound, pitch:number, tick:number, beats:number, level:number, pan=0) =>
      play(instrument,pitch,pulse(tick),beat*beats,level*intensity,pan);
    if (instruments.has('Strings')) {
      chord.forEach((n,i) => hit('Strings',n+12,0,2.42,film ? 0.12 : 0.075,(i-1)*0.52));
    }
    if (instruments.has('Guitar')) {
      const strum = [bass+12, ...chord, chord[0]+12];
      const ticks = last ? [0] : acoustic ? (second ? [0,0.5+swing,1.5+swing] : [0,1,1.5+swing]) : [0,1.5+swing];
      ticks.forEach((tick,j) => {
        const down = tick % 1 === 0;
        strum.forEach((n,i) => {
          if (!down && i < 2) return;
          play('Guitar',n,pulse(tick)+(down?i:4-i)*0.013,(last ? 2.2 : 1.4)*beat,
            intensity*(j === 0 ? 0.19 : 0.115), -0.24 + i*0.12);
        });
      });
    }
    if (instruments.has('Piano') || instruments.has('Electric keys')) {
      for (const instrument of ['Piano','Electric keys'] as const) {
        if (!instruments.has(instrument)) continue;
        const ticks = last || film ? [0] : dance ? [0.5,1.5] : soft ? [0,1.5+swing] : [0,1];
        ticks.forEach((tick,j) => chord.forEach((n,i) =>
          hit(instrument,n,tick+i*0.014,last ? 2.4 : dance ? 0.46 : j ? 0.77 : 1.95,
            j ? 0.117 : 0.202, (i-1)*0.25)));
        if (film || !instruments.has('Bass')) hit(instrument,bass+12,0,2,0.19,-0.1);
        if (film && !last) hit(instrument,chord[1]+12,1,1.3,0.12,0.25);
      }
    }
    if (instruments.has('Synth')) {
      const ticks = dance && !last ? [0,0.5,1,1.5] : [0];
      ticks.forEach(tick => chord.forEach((n,i) =>
        hit('Synth',n,tick,dance ? 0.42 : 2.1,dance ? 0.15 : 0.085,(i-1)*0.5)));
    }
    if (instruments.has('Bass') && !intro) {
      hit('Bass',bass,0,soft || film || last ? 1.95 : 0.88,0.39);
      if (!last && !film) hit('Bass',bass+(second && lift ? 7 : 0),soft ? 1.5+swing : 1,soft ? 0.46 : 0.82,0.305);
    }
    if (instruments.has('Drums') && (!intro || dance)) {
      hit('kick',0,0,1,0.67);
      if (last) return;
      if (dance) hit('kick',0,1,1,0.61);
      if (!dance && (second || lift)) hit('kick',0,1.5+swing,0.8,0.43);
      hit('snare',0,1,0.83,acoustic ? 0.22 : 0.43,0.08);
      const count = (dance || (lift && second)) ? 8 : 4;
      for (let i = 0; i < count; i++) {
        hit('hat',0,i*2/count+(i%2?swing:0),0.27,(i%2 ? 0.088 : 0.145)*(acoustic ? 0.65 : 1),0.32);
      }
      if (second && bar%4 === 3) {
        hit('snare',0,1.5,0.36,0.22,-0.08);
        hit('snare',0,1.75,0.3,0.26,0.14);
      }
    }
  });
  return [left, right];
}
