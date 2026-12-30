import assert from 'node:assert/strict';
import test from 'node:test';
import {cleanSinging, reduceRoomNoise} from './cleanSinging';
import {analyzeSinging, DEFAULT_SONG, INSTRUMENTS, planChords, STYLES} from './songAnalysis';
import {songSession} from './songMix';
import {tuneVocal} from './vocalTuning';

const rate = 24000;
const tau = 2*Math.PI;
function signal(seconds:number, sample:(time:number)=>number) {
  return Float32Array.from({length:seconds*rate},(_,i) => sample(i/rate));
}
function rms(data:Float32Array, from=0, to=data.length/rate) {
  let energy = 0;
  for (let i=Math.round(from*rate); i<Math.round(to*rate); i++) energy += data[i]**2;
  return Math.sqrt(energy/((to-from)*rate));
}
function pitch(data:Float32Array) {
  let up = 0;
  for (let i=rate;i<4*rate;i++) if (data[i-1] < 0 && data[i] >= 0) up++;
  return up / 3;
}
const tone = (hz:number) => signal(5,t => 0.16*Math.sin(tau*t*hz));
const pulsed = (bpm:number) => signal(9,t => {
  const beat = (t*bpm/60)%1;
  const env = Math.min(1,beat*20,Math.max(0,(0.87-beat)*16));
  return env*0.14*Math.sin(tau*220*t+0.52*Math.sin(tau*4*t));
});

test('a steady voice has no reliable tempo, a silent take gives guidance', () => {
  assert.throws(() => songSession(new Float32Array(rate*5),rate),/No clear singing/);
  const {info} = analyzeSinging(tone(220),rate);
  assert.equal(info.freeTime,true);
  assert.equal(info.uncertainKey,true);
  assert.equal(info.style,'Cinematic');
});

test('repeated attacks set the beat, tempo and phase can be overridden', () => {
  for (const tempo of [70,88,100,120,152]) {
    const analysis = analyzeSinging(pulsed(tempo),rate);
    assert.ok(Math.abs(analysis.info.bpm-tempo) <= 1,JSON.stringify(analysis.info));
    const chords = planChords(analysis,{...DEFAULT_SONG,bpm:120,offset:175});
    assert.equal(chords[0].start,analysis.info.first+0.175);
    assert.ok(chords.every(c=>Math.abs(c.beat-0.5)<1e-6 && c.notes.length === 3));
  }
});

test('flat and sharp takes approach concert pitch with stronger correction', () => {
  for (const hz of [215,225]) {
    const original = tone(hz);
    const a = analyzeSinging(original,rate);
    const tune = (amount:number) => tuneVocal(original,rate,a,9,amount);
    assert.equal(tune(0),original);
    const studio = tune(DEFAULT_SONG.tuning);
    assert.equal(studio.length,original.length);
    assert.ok(Math.abs(pitch(studio)-220)<2);
    assert.ok(Math.abs(pitch(tune(100))-220)<0.6);
    assert.ok(rms(studio)>rms(original)*0.94);
    assert.equal(pitch(original),hz);
  }
});

test('correction reduces slow pitch wavering, preserves unvoiced edges', () => {
  const take = signal(6,t=> t<0.5 || t>5.5 ? 0 : 0.18*Math.sin(tau*220*t+3.3*Math.sin(tau*1.4*t)));
  const a = analyzeSinging(take,rate);
  const output = tuneVocal(take,rate,a,9,75);
  const spread = (data:typeof a) => Math.sqrt(data.pitches.reduce((sum,p)=>sum+(p.midi-57)**2,0)/data.pitches.length);
  assert.ok(spread(analyzeSinging(output,rate)) < spread(a)*0.65);
  assert.equal(rms(output,0,0.45),0);
  assert.equal(rms(output,5.55,6),0);
});

test('room noise falls in pauses and uneven phrases become more even', () => {
  let seed = 177;
  const noisy = signal(6,t=>{
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    const amplitude = t<1 || t>5 ? 0 : t<3 ? 0.05 : 0.32;
    return amplitude*Math.sin(tau*220*t) + 0.02*(seed/4294967296-0.5);
  });
  const quiet = reduceRoomNoise(noisy,rate);
  assert.ok(rms(quiet,0.1,0.8)<rms(noisy,0.1,0.8)*0.55);
  assert.ok(rms(quiet,3.3,4.6)>rms(noisy,3.3,4.6)*0.93);
  const clean = cleanSinging(noisy,rate);
  const contrast = (data:Float32Array)=>rms(data,3.3,4.6)/rms(data,1.3,2.6);
  assert.ok(contrast(clean)<contrast(noisy)*0.8);
});

test('every style and every instrument produces audible, bounded backing', () => {
  const source = pulsed(100);
  const session = songSession(source,rate);
  const listen = 'Backing';
  const snapshots = new Set<number>();
  for (const style of STYLES) {
    const [left,right] = session.render({...DEFAULT_SONG,style,listen});
    assert.equal(left.length,source.length);
    assert.ok(right.every(v=>Math.abs(v)<=0.881));
    snapshots.add(rms(left));
  }
  assert.equal(snapshots.size,STYLES.length);
  for (const sound of INSTRUMENTS) {
    const [track] = session.render({...DEFAULT_SONG,instruments:[sound],listen});
    assert.ok(rms(track)>0.009,sound);
  }
});

test('mix is repeatable, controls isolate each track and preserve the timeline', () => {
  const source = tone(225);
  const session = songSession(source,rate);
  const [l,r] = session.render(DEFAULT_SONG);
  assert.notDeepEqual(l,r);
  const vocals = session.render({...DEFAULT_SONG,listen:'Vocals',reverb:0,doubling:0});
  assert.deepEqual(vocals[0],vocals[1]);
  assert.ok(Math.abs(pitch(vocals[0])-220)<2);
  const band = session.render({...DEFAULT_SONG,listen:'Backing'});
  assert.notDeepEqual(band[0],vocals[0]);
  assert.deepEqual(session.render({...DEFAULT_SONG,listen:'Backing',voice:-12}),band);
  assert.deepEqual(session.render(DEFAULT_SONG),[l,r]);
  const loud = session.render({...DEFAULT_SONG,voice:6,music:6,doubling:60,reverb:55});
  assert.ok(loud.every(c=>c.length===source.length && c.every(v=>Math.abs(v)<=0.881)));
});

test('WAV export interleaves the stereo mix and keeps isolated mono speech valid', async () => {
  const {audioBufferToWavBlob} = await import('../utils/audioUtils');
  const tracks = [Float32Array.of(-1,0.5),Float32Array.of(1,-0.5)];
  for (const count of [1,2]) {
    const buffer = {sampleRate:rate,numberOfChannels:count,getChannelData:(i:number)=>tracks[i]} as AudioBuffer;
    const wav = new DataView(await audioBufferToWavBlob(buffer).arrayBuffer());
    assert.equal(wav.getUint16(22,true),count);
    assert.equal(wav.getUint32(40,true),4*count);
    const data = Array.from({length:2*count},(_,i)=>wav.getInt16(44+i*2,true));
    assert.deepEqual(data,count===1 ? [-32768,16383] : [-32768,32767,16383,-16384]);
  }
});
