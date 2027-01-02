import test from 'node:test';
import assert from 'node:assert/strict';
import { onVideoAdvancing } from './videoReady';

function fakeVideo() {
  const video = Object.assign(new EventTarget(), {
    videoWidth: 320, videoHeight: 480, clientWidth: 320, clientHeight: 480, readyState: 2, currentTime: 0,
  });
  return video as unknown as HTMLVideoElement;
}

function frameVideo() {
  const video = fakeVideo();
  const callbacks = new Map<number, VideoFrameRequestCallback>();
  let id = 0;
  video.requestVideoFrameCallback = (callback) => {
    callbacks.set(++id, callback);
    return id;
  };
  video.cancelVideoFrameCallback = (handle) => { callbacks.delete(handle); };
  function present(mediaTime: number) {
    for (const [handle, callback] of [...callbacks]) {
      callbacks.delete(handle);
      callback(performance.now(), { mediaTime } as VideoFrameCallbackMetadata);
    }
  }
  return { video, present, callbacks };
}

test('wait for advancing video even if the audio clock is already running', () => {
  const { video, present, callbacks } = frameVideo();
  let starts = 0;
  onVideoAdvancing(video, () => starts++);
  video.currentTime = 5;
  video.dispatchEvent(new Event('timeupdate'));
  present(0);
  present(0);
  assert.equal(starts, 0);
  present(0.04);
  assert.equal(starts, 1);
  assert.equal(callbacks.size, 0);
});

test('stopping while waiting for the second frame cannot start a stale greeting', () => {
  const { video, present, callbacks } = frameVideo();
  const cancel = onVideoAdvancing(video, () => assert.fail('should not start'));
  present(0);
  cancel();
  assert.equal(callbacks.size, 0);
  present(0.04);
});

test('legacy browsers require loaded video with dimensions and an advancing clock', () => {
  const video = fakeVideo();
  let starts = 0;
  const tick = (time: number) => {
    video.currentTime = time;
    video.dispatchEvent(new Event('timeupdate'));
  };
  Object.assign(video, { videoWidth: 0 });
  onVideoAdvancing(video, () => starts++);
  tick(0.1);
  tick(0.2);
  Object.assign(video, { videoWidth: 320 });
  tick(0.3);
  assert.equal(starts, 0);
  tick(0.4);
  tick(0.5);
  assert.equal(starts, 1);
  const cancel = onVideoAdvancing(video, () => assert.fail('should not restart'));
  cancel();
  tick(0.6);
  tick(0.7);
});

test('a stalled picture requests less data and resumes without restarting the room', async () => {
  const { watchVideoDelivery } = await import('./videoReady');
  const { video, present, callbacks } = frameVideo();
  let now = 0;
  const requests: string[] = [];
  const delivery = watchVideoDelivery(video, {
    quality: q => requests.push(q),
    enabled: value => requests.push(value ? 'resume' : 'pause'),
  }, () => now);
  present(0);
  now = 60;
  present(.06);
  now = 700;
  delivery.check();
  assert.deepEqual(requests, ['medium', 'low']);
  assert.equal(delivery.stalls, 1);
  now = 1500;
  delivery.check();
  assert.equal(requests.at(-1), 'pause');
  now = 1750;
  delivery.check();
  assert.equal(requests.at(-1), 'resume');
  now = 3300;
  delivery.check();
  assert.equal(requests.length, 4);
  for (let i = 0; i < 400; i++) {
    now += 40;
    present(now / 1000);
    if (i % 5 === 0) delivery.check();
  }
  assert.equal(requests.at(-1), 'medium');
  assert.equal(delivery.stalls, 1);
  delivery.close();
  assert.equal(callbacks.size, 0);
});

test('large windows can receive full quality and hidden tabs do not trigger a video restart', async () => {
  const { watchVideoDelivery } = await import('./videoReady');
  const { video, present } = frameVideo();
  let now = 0;
  const doc = {hidden: false};
  Object.assign(video, {clientHeight: 760, ownerDocument: doc});
  const requests: string[] = [];
  const delivery = watchVideoDelivery(video, {
    quality: q => requests.push(q), enabled: () => assert.fail('unexpected reset'),
  }, () => now);
  present(.1);
  doc.hidden = true;
  now = 3000;
  delivery.check();
  doc.hidden = false;
  now = 5000;
  delivery.check();
  assert.deepEqual(requests, ['high']);
  assert.equal(delivery.stalls, 0);
  delivery.close();
});

test('request a smaller layer before a half-second freeze, without counting a brief gap as a stall', async () => {
  const { watchVideoDelivery } = await import('./videoReady');
  const { video, present } = frameVideo();
  let now = 0;
  const requests: string[] = [];
  const delivery = watchVideoDelivery(video, {
    quality: q => requests.push(q), enabled: () => assert.fail('unexpected reset'),
  }, () => now);
  present(.1);
  now = 360;
  delivery.check();
  assert.deepEqual(requests, ['medium', 'low']);
  now = 470;
  present(.57);
  delivery.check();
  assert.equal(delivery.stalls, 0);
  now += 13000;
  present(13.57);
  delivery.check();
  assert.equal(requests.at(-1), 'medium');
  delivery.close();
});

test('HD follows the display, recovers in stages and reports actual frames rather than the requested layer', async () => {
  const {watchVideoDelivery} = await import('./videoReady');
  const {video,present} = frameVideo();
  const tiers:string[] = [];
  let ms = 0;
  const d = watchVideoDelivery(video,{quality:q=>tiers.push(q),enabled:()=>{}},()=>ms);
  const frame = () => { present(ms/1000); d.check(); };
  frame();
  Object.assign(video,{ownerDocument:{defaultView:{devicePixelRatio:2}}});
  ms=50; frame();
  assert.deepEqual(tiers,['medium','high']);
  Object.assign(video,{ownerDocument:{defaultView:{devicePixelRatio:1}}});
  ms=100; frame();
  assert.equal(tiers.at(-1),'medium');
  d.setHD(true);
  assert.equal(tiers.at(-1),'high');
  for(ms=150;ms<=1050;ms+=50) frame();
  assert.equal(d.stats().fps,20);
  assert.equal(d.stats().width,320);
  ms=1450; d.check();
  assert.equal(tiers.at(-1),'medium');
  ms=1620; d.check();
  assert.equal(tiers.at(-1),'medium');
  ms=1780; d.check();
  assert.equal(tiers.at(-1),'low');
  Object.assign(video,{clientWidth:820,clientHeight:1100});
  for(ms=1800;ms<=2400;ms+=50) frame();
  assert.equal(tiers.at(-1),'low');
  for(;ms<=3100;ms+=50) frame();
  assert.equal(tiers.at(-1),'medium');
  for(;ms<=4200;ms+=50) frame();
  assert.equal(tiers.at(-1),'high');
  d.close();
});

test('enlarging the window raises the quality ceiling on the next check', async()=>{
  const {watchVideoDelivery} = await import('./videoReady');
  const {video,present} = frameVideo();
  const tiers:string[] = [];
  const d=watchVideoDelivery(video,{quality:q=>tiers.push(q),enabled:()=>{}},()=>0);
  present(0);
  Object.assign(video,{clientHeight:900});
  d.check();
  assert.deepEqual(tiers,['medium','high']);
  d.close();
});

test('a small HD call waits for the first keyframe without an immediate downgrade',async()=>{
  const {watchVideoDelivery}=await import('./videoReady');
  const {video,present}=frameVideo();
  const tiers:string[]=[];
  let now=0;
  const d=watchVideoDelivery(video,{quality:q=>tiers.push(q),enabled:()=>{}},()=>now,true);
  now=810;
  d.check();
  assert.deepEqual(tiers,['high']);
  assert.equal(d.stalls,0);
  present(.01);
  now=1200;
  d.check();
  assert.deepEqual(tiers,['high','medium']);
  now=1280; present(.09); d.check();
  for (;now<2600;now+=40) { present(now/1000); d.check(); }
  assert.deepEqual(tiers,['high','medium','high']);
  assert.equal(d.stalls,0);
  d.close();
});

test('late callbacks keep HD when frames are still being displayed, dropped frames do not count',async()=>{
  const {watchVideoDelivery}=await import('./videoReady');
  const {video,present}=frameVideo();
  const tiers:string[]=[];
  let now=0,total=10,dropped=1;
  Object.assign(video,{getVideoPlaybackQuality:()=>({totalVideoFrames:total,droppedVideoFrames:dropped})});
  const d=watchVideoDelivery(video,{quality:q=>tiers.push(q),enabled:()=>{}},()=>now,true);
  present(.1);
  d.check();
  now=400;total+=9;d.check();
  now=1010;total+=12;d.check();
  assert.deepEqual(tiers,['high']);
  assert.equal(d.stalls,0);
  now=1400;total+=5;dropped+=5;d.check();
  assert.deepEqual(tiers,['high','medium']);
  now=1620;d.check();
  assert.equal(d.stalls,1);
  d.close();
});

test('fresh frames for playback recovery exclude startup, stalls and hidden tabs', async () => {
  const { watchVideoDelivery } = await import('./videoReady');
  const { video, present } = frameVideo();
  const doc = { hidden: false };
  Object.assign(video, { ownerDocument: doc });
  let time = 0;
  const delivery = watchVideoDelivery(video, { quality() {}, enabled() {} }, () => time);
  assert.equal(delivery.advancing, false);
  present(.04);
  assert.equal(delivery.advancing, true);
  time += 510;
  assert.equal(delivery.advancing, false);
  present(.08);
  doc.hidden = true;
  delivery.check();
  assert.equal(delivery.advancing, false);
  doc.hidden = false;
  delivery.check();
  assert.equal(delivery.advancing, false);
  present(.12);
  assert.equal(delivery.advancing, true);
  delivery.close();
});
