import assert from 'node:assert/strict';
import test from 'node:test';
import { GreetingTiming, shouldSampleFrame } from './previewTiming';

function atRest() {
  const timing = new GreetingTiming();
  timing.sample(0, 0.02);
  timing.sample(40, 0.03);
  timing.sample(80, 0.02);
  return timing;
}

test('greeting timing ignores brief jitter and measures sustained movement against sound', () => {
  const timing = atRest();
  timing.sample(120, 0.11);
  timing.sample(160, 0.02);
  timing.sound = 200;
  timing.sample(280, 0.15);
  timing.sample(320, 0.12);
  assert.match(timing.result(), /80 ms after sound/);
});

test('movement before the first sound keeps its sign', () => {
  const timing = atRest();
  timing.sample(120, 0.12);
  timing.sample(160, 0.16);
  timing.sound = 180;
  assert.match(timing.result(), /60 ms before sound/);
});

test('missing idle frames or an isolated change cannot establish mouth timing', () => {
  const missing = new GreetingTiming();
  missing.sound = 100;
  for (let i = 1; i <= 4; i++) missing.sample(i * 100, i / 10);
  assert.match(missing.result(), /unavailable/);
  const stalled = atRest();
  stalled.sound = 100;
  stalled.sample(120, 0.15);
  stalled.sample(900, 0.16);
  assert.match(stalled.result(), /unavailable/);
});

test('keep 25–30 fps through the whole reply and cap faster streams after the opening', () => {
  for (const elapsed of [0, -5]) assert.equal(shouldSampleFrame(100, 100 + elapsed, true), false);
  assert.equal(shouldSampleFrame(100, 116, false), false);
  assert.equal(shouldSampleFrame(100, 116, true), true);
  for (const elapsed of [33, 40]) {
    assert.equal(shouldSampleFrame(100, 100 + elapsed, true), true);
    assert.equal(shouldSampleFrame(100, 100 + elapsed, false), true);
  }
  assert.equal(shouldSampleFrame(100, 166, false), true);
});

test('keep a single pending frame, preserve its display timestamp and close the worker', async () => {
  const { previewTiming } = await import('./previewTiming');
  let frame!: VideoFrameRequestCallback;
  const video = {
    videoWidth: 360, videoHeight: 480,
    requestVideoFrameCallback(cb: VideoFrameRequestCallback) { frame = cb; return 1; },
    cancelVideoFrameCallback() {},
  } as unknown as HTMLVideoElement;
  const seen: number[] = [];
  let closed = false;
  let released = false;
  let worker!: FakeWorker;
  const sent: number[] = [];
  class FakeWorker {
    constructor() {
      worker = this;
      queueMicrotask(() => this.onmessage({data:{ready:true}}));
    }
    onmessage!: (e: { data: unknown }) => void;
    postMessage(data: {time: number}) { sent.push(data.time); }
    terminate() { closed = true; }
  }
  Object.assign(globalThis, {Worker: FakeWorker, createImageBitmap: async () => ({close(){ released = true; }})});
  const tracker = await previewTiming(video, t => seen.push(t));
  tracker!.start();
  const next = (time: number) => frame(time, {expectedDisplayTime: time, receiveTime: time-40} as VideoFrameCallbackMetadata);
  const start = performance.now();
  next(start);
  await new Promise(resolve => setImmediate(resolve));
  next(start + 100);
  assert.deepEqual(sent, [start]);
  worker.onmessage({data:{time:start, aperture:.15}});
  assert.deepEqual(seen,[start]);
  let warmed = false;
  void tracker!.resting.then(() => { warmed = true; });
  for (const step of [200, 300]) {
    assert.equal(warmed, false);
    next(start + step);
    await new Promise(resolve => setImmediate(resolve));
    worker.onmessage({data:{time:start + step, aperture:.1}});
    await Promise.resolve();
  }
  assert.equal(warmed,true);
  next(start + 400);
  tracker!.close();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed,true);
  assert.equal(released,true);
  assert.deepEqual(sent,[start,start+200,start+300]);
});

test('expression checks only sample the returned video in an eligible pause and stop on hangup',async t=>{
  const {previewTiming}=await import('./previewTiming');
  const original={Worker:globalThis.Worker,createImageBitmap:globalThis.createImageBitmap};
  t.after(()=>Object.assign(globalThis,original));
  let frame!:VideoFrameRequestCallback;
  let watching=false,closed=false;
  const sent:number[]=[],seen:number[]=[];
  const video={videoWidth:360,videoHeight:480,
    requestVideoFrameCallback(cb:VideoFrameRequestCallback){frame=cb;return 1;},
    cancelVideoFrameCallback(){},
  } as unknown as HTMLVideoElement;
  class ExpressionWorker {
    constructor(url:string){
      assert.equal(url,'/call-avatar/lip-tracker.js?expression=1');
      queueMicrotask(()=>this.onmessage({data:{ready:true}}));
    }
    onmessage!:(e:{data:unknown})=>void;
    postMessage({time}:{time:number}){
      sent.push(time);
      this.onmessage({data:{time,smile:.82}});
    }
    terminate(){closed=true;}
  }
  Object.assign(globalThis,{Worker:ExpressionWorker,createImageBitmap:async (source:unknown)=>{
    assert.equal(source,video);
    return {close(){}};
  }});
  const controller=new AbortController();
  const probe=await previewTiming(video,undefined,undefined,controller.signal,{
    watchExpression:()=>watching,observeSmile:(_,score)=>seen.push(score),
  });
  probe!.start();
  const start=performance.now();
  const tick=async(ms:number)=>{
    frame(start+ms,{expectedDisplayTime:start+ms} as VideoFrameCallbackMetadata);
    await Promise.resolve();
  };
  await tick(0);
  watching=true;
  await tick(100);
  await tick(150);
  await tick(300);
  watching=false;
  await tick(600);
  controller.abort();
  watching=true;
  await tick(900);
  assert.equal(closed,true);
  assert.deepEqual(sent,[start+100,start+300]);
  assert.deepEqual(seen,[.82,.82]);
});
