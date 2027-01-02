import test from 'node:test';
import assert from 'node:assert/strict';
import { returnedSpeech } from './returnedSpeech';

test('the return monitor only reads performer audio, includes output delay, and cancels interrupted onsets', t => {
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  const stream = {} as MediaStream;
  let level = 0, heard = 0, disconnects = 0, samples = 0;
  const analyser = {
    getFloatTimeDomainData(data: Float32Array) { samples++; data.fill(level); },
  };
  const ctx = {
    state: 'running', sampleRate: 48000, createAnalyser: () => analyser,
    createMediaStreamSource(input: MediaStream) {
      assert.equal(input, stream);
      return { connect(node: AudioNode) { assert.equal(node, analyser); }, disconnect() { disconnects++; } };
    },
  } as unknown as AudioContext;
  const monitor = returnedSpeech(ctx, stream, () => 65);
  const detections:boolean[]=[];
  const start = () => monitor.arm(detected => { heard++; detections.push(detected); });
  start();
  level = 0.0001;
  t.mock.timers.tick(640);
  assert.equal(heard, 0);
  level = 0.05;
  t.mock.timers.tick(30);
  assert.equal(heard, 0);
  t.mock.timers.tick(80);
  assert.equal(heard, 1);
  const count = samples;
  t.mock.timers.tick(3000);
  assert.equal(samples, count, 'monitor sleeps between replies');
  start();
  t.mock.timers.tick(30);
  monitor.cancel();
  t.mock.timers.tick(5000);
  assert.equal(heard, 1);
  level = 0;
  start();
  t.mock.timers.tick(2600);
  assert.equal(heard, 2, 'very quiet speech has a bounded fallback');
  assert.deepEqual(detections,[true,false],'the fallback cannot count as a measured reply');
  start();
  monitor.close();
  t.mock.timers.tick(5000);
  assert.equal(heard, 2);
  assert.equal(disconnects, 1);
});

test('a browser that cannot analyse remote speech still starts the normal reaction', () => {
  let heard = 0;
  const monitor = returnedSpeech({state:'running'} as AudioContext, {} as MediaStream, () => 0);
  monitor.arm(() => { heard++; });
  monitor.close();
  assert.equal(heard, 1);
});

test('a slow avatar still reports the real first sound after two seconds of rendering', t => {
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  let level = 0;
  const ctx = {
    state: 'running', createAnalyser: () => ({ getFloatTimeDomainData(data: Float32Array) { data.fill(level); } }),
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
  } as unknown as AudioContext;
  const monitor = returnedSpeech(ctx, {} as MediaStream, () => 65);
  const results: boolean[] = [];
  monitor.arm(detected => results.push(detected));
  t.mock.timers.tick(2100);
  assert.deepEqual(results, []);
  level = .05;
  t.mock.timers.tick(20);
  assert.deepEqual(results, []);
  t.mock.timers.tick(65);
  assert.deepEqual(results, [true]);
  monitor.close();
});

test('a canceled syllable draining at replacement time stays inaudible and cannot count as the next onset', t => {
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  let level = .06;
  const ctx = {
    state: 'running', createAnalyser: () => ({ getFloatTimeDomainData(data: Float32Array) { data.fill(level); } }),
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
  } as unknown as AudioContext;
  const monitor = returnedSpeech(ctx, {} as MediaStream, () => 0);
  const events: string[] = [];
  const replace = () => monitor.arm(detected => events.push(detected ? 'speech' : 'timeout'), () => events.push('open'));
  replace();
  for(let i=0; i<6; i++) t.mock.timers.tick(20);
  assert.deepEqual(events, []);
  level = 0;
  for(let i=0; i<5; i++) t.mock.timers.tick(20);
  assert.deepEqual(events, ['open']);
  level = .05;
  t.mock.timers.tick(20);
  assert.deepEqual(events, ['open','speech']);
  replace();
  monitor.cancel();
  t.mock.timers.tick(3000);
  assert.deepEqual(events, ['open','speech']);
  monitor.close();
});

test('a noisy return cannot leave the speaker muted, and teardown cancels a queued release', t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  let level = .15;
  const ctx = {
    state: 'running', createAnalyser: () => ({ getFloatTimeDomainData(data: Float32Array) { data.fill(level); } }),
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
  } as unknown as AudioContext;
  const monitor = returnedSpeech(ctx, {} as MediaStream, () => 0);
  const events: string[] = [];
  monitor.arm(() => events.push('speech'), () => events.push('open'));
  t.mock.timers.tick(240);
  t.mock.timers.tick(100);
  assert.deepEqual(events,['open']);
  level = 0;
  t.mock.timers.tick(40);
  level = .08;
  t.mock.timers.tick(40);
  assert.deepEqual(events,['open','speech']);
  monitor.arm(() => events.push('late'), () => events.push('unmuted after close'));
  monitor.close();
  t.mock.timers.tick(3000);
  assert.deepEqual(events,['open','speech']);
});

test('a quiet gap before the last canceled word cannot reopen an already measured slow renderer', t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  let level = 0, elapsed = 0;
  const ctx = {
    state: 'running', get currentTime(){return elapsed / 1000;},
    createAnalyser: () => ({ getFloatTimeDomainData(data: Float32Array) { data.fill(level); } }),
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
  } as unknown as AudioContext;
  const monitor = returnedSpeech(ctx, {} as MediaStream, () => 0);
  const events:string[]=[];
  function play(ms:number, value:number){
    level=value;
    for(let i=0;i<ms;i+=20){elapsed+=20;t.mock.timers.tick(20);}
  }
  monitor.arm(detected=>events.push(detected?'first':'timeout'));
  play(1700,0);play(40,.06);
  assert.deepEqual(events,['first']);
  // Replacement synthesis arrives 460 ms after the cut. The canceled
  // word arrives 740 ms after it, despite an initially quiet return.
  monitor.arm(detected=>events.push(detected?'next':'timeout'),()=>events.push('open'));
  play(280,0);play(100,.06);
  assert.deepEqual(events,['first']);
  play(180,0);
  assert.deepEqual(events,['first','open']);
  play(1200,0);play(40,.05);
  assert.deepEqual(events,['first','open','next']);
  monitor.close();
});

test('opening hold can release early without leaving expression timing stuck at 1500 ms',t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  let audible=false, hold=1500, taps=0;
  const events:boolean[]=[];
  const ctx={
    state:'running', currentTime:0,
    createAnalyser(){
      const output=taps++%2===1;
      return {getFloatTimeDomainData(a:Float32Array){a.fill(!output || audible ? .08 : 0);}};
    },
    createMediaStreamSource(){return {connect(){},disconnect(){}};},
  } as unknown as AudioContext;
  let connections=0;
  const output={connect(){connections++;},disconnect(to:AudioNode){assert.ok(to);connections--;}} as unknown as AudioNode;
  const monitor=returnedSpeech(ctx,{} as MediaStream,()=>hold,()=>output);
  monitor.arm(value=>events.push(value));
  t.mock.timers.tick(20);
  hold=100;
  t.mock.timers.tick(100);
  assert.deepEqual(events,[]);
  audible=true;
  t.mock.timers.tick(20);
  assert.deepEqual(events,[true]);
  assert.equal(connections,0);
  t.mock.timers.tick(2000);
  assert.deepEqual(events,[true]);
  monitor.close();
});

test('a silent output after active input never counts as a heard reply',t=>{
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  let n=0;
  const ctx={state:'running',currentTime:0,
    createAnalyser(){
      const first=!n++;
      return {getFloatTimeDomainData(a:Float32Array){a.fill(first ? .1 : 0);}};
    }, createMediaStreamSource(){return {connect(){},disconnect(){}};},
  } as unknown as AudioContext;
  const output={connect(){},disconnect(){}} as unknown as AudioNode;
  const monitor=returnedSpeech(ctx,{} as MediaStream,()=>65,()=>output);
  const heard:boolean[]=[];
  monitor.arm(value=>heard.push(value));
  t.mock.timers.tick(20);
  t.mock.timers.tick(3000);
  assert.deepEqual(heard,[false]);
  monitor.close();
});

test('recovery needs this reply to be heard, fresh frames and sustained silence beyond speaker delay', t => {
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  let level = .05, delay = 0;
  const track = {enabled:true, muted:false, readyState:'live'};
  const ctx = {
    state: 'running', currentTime: 0,
    createAnalyser: () => ({ getFloatTimeDomainData(data: Float32Array) { data.fill(level); } }),
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
  };
  const stream = {getAudioTracks: () => [track]} as unknown as MediaStream;
  const monitor = returnedSpeech(ctx as unknown as AudioContext, stream, () => delay);
  function tick(n: number, frames = true) {
    let result;
    while (n-- > 0) { ctx.currentTime += .1; result = monitor.playbackTail(frames); }
    return result;
  }
  monitor.arm(() => {});
  assert.equal(tick(1), undefined);
  t.mock.timers.tick(20);
  assert.equal(tick(2), 'pending');
  level = 0;
  assert.equal(tick(9), 'pending');
  level = .02;
  assert.equal(tick(1), 'pending');
  delay = 1500;
  level = 0;
  assert.equal(tick(18), 'pending');
  assert.equal(tick(12), 'drained');
  assert.equal(tick(2, false), undefined);
  assert.equal(tick(2), 'pending');
  ctx.currentTime += 3; // A sleeping tab cannot prove continuous silence.
  assert.equal(tick(1), 'pending');
  track.muted = true;
  assert.equal(tick(30), undefined);
  track.muted = false;
  ctx.state = 'suspended';
  assert.equal(tick(30), undefined);
  ctx.state = 'running';
  assert.equal(tick(30), 'drained');
  monitor.arm(() => {});
  t.mock.timers.tick(4500);
  assert.equal(tick(32), undefined, 'unheard reply');
  delay = 0; level = .04;
  monitor.arm(() => {});
  t.mock.timers.tick(20);
  monitor.cancel();
  level = 0;
  assert.equal(tick(30), undefined);
  monitor.close();
});
