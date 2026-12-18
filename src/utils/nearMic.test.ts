import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { nearMicProcessor, muteInput } from './nearMic';

for (const sampleRate of [16000,44100,48000]) test('near mic suppression and interruption at '+sampleRate, () => {
  const events:string[] = [];
  let processor:any;
  runInNewContext(nearMicProcessor, {
    sampleRate, AudioWorkletProcessor:class { port = {postMessage:(event:string)=>events.push(event)}; },
    registerProcessor:(_:string, Processor:any)=> { processor = new Processor(); }
  });
  function play(ms:number, amplitude:number) {
    const audio = Float32Array.from({length:Math.round(ms*sampleRate/1000)},(_,i)=>amplitude*Math.sin(2*Math.PI*200*i/sampleRate));
    const output = new Float32Array(audio.length);
    for(let i=0;i<audio.length;i+=128) processor.process([[audio.subarray(i,i+128)]],[[output.subarray(i,i+128)]]);
    return output;
  }
  assert.ok(play(800,0.012).every(x=>!x));
  // A gradual rise in room noise passes the old fixed threshold.
  for (const level of [0.018,0.024,0.032]) assert.ok(play(900,level).every(x=>!x));
  play(10,0.4);
  assert.ok(play(200,0).every(x=>!x));
  assert.deepEqual(events,[]);
  const phrase=play(120,0.09);
  assert.ok(phrase.slice(Math.round(sampleRate*0.04)).some(x=>x>0.08));
  assert.deepEqual(events,['near']);
  play(90,0); play(100,0.022);
  assert.deepEqual(events,['near']);
  play(400,0);
  assert.deepEqual(events,['near','quiet']);
  play(120,0.09);
  processor.port.onmessage();
  assert.ok(play(100,0).every(x=>!x));
  play(800,0);
  // After silence, keep the original quiet-background rejection floor.
  assert.ok(play(150,0.024).every(x=>!x));
  assert.ok(play(150,0.04).some(x=>x>0.03));
});

test('mute controls output even without the filter',()=>{
  const track={enabled:true};
  const stream={getAudioTracks:()=>[track]} as unknown as MediaStream;
  muteInput(stream,true); assert.equal(track.enabled,false);
  muteInput(stream,false); assert.equal(track.enabled,true);
});
