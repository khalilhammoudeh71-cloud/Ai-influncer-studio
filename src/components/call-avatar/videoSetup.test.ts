import {test} from 'node:test';
import assert from 'node:assert/strict';
import {videoPreparation,prepareVideoTransport,fastRelay} from './videoSetup';
import {videoTimings} from './videoReady';
import {stageLayout, fitWindow} from './windowSize';
import {pairedPlaybackStream} from './voiceDelay';

test('warm only the authorized media host without a token, room, or waiting for the network', async () => {
  const controller = new AbortController();
  const calls: Array<[unknown,RequestInit|undefined]> = [];
  const request: typeof fetch = async (url,init) => {
    calls.push([url,init]);
    throw Error('offline');
  };
  for (const url of [undefined, null, false, 'ws://bad','wss://user:pass@example.net','wss://example.net/?key=secret','wss://host/token']) {
    prepareVideoTransport(url, controller.signal, request);
  }
  assert.equal(calls.length,0);
  assert.equal(prepareVideoTransport('wss://room.invalid/',controller.signal,request),undefined);
  const [url, opts] = calls[0];
  assert.equal(url,'https://room.invalid/');
  assert.equal(opts?.method,'HEAD');
  assert.equal(opts?.credentials,'omit');
  assert.equal(opts?.redirect,'error');
  assert.equal(opts?.body,undefined);
  assert.equal(opts?.headers,undefined);
  assert.equal(opts?.signal?.aborted,false);
  controller.abort();
  assert.equal(opts?.signal?.aborted,true);
  prepareVideoTransport('wss://room.invalid/',controller.signal,request);
  assert.equal(calls.length,1);
});

test('expanded call uses all available height for the photo and clips only transport padding', () => {
  const stage = stageLayout(700, 604, 700, 1000, 1);
  assert.ok(Math.abs(stage.height - 604) < .01);
  assert.ok(Math.abs(stage.width - 422.8) < .01);
  assert.equal(stage.top, 0);
  assert.ok(Math.abs(stage.left - 138.6) < .01);
  assert.ok(stage.videoHeight > stage.height);
  assert.equal(stage.videoWidth, stage.width);
  assert.ok(Math.abs(stage.videoWidth / stage.videoHeight - 2 / 3) < .0001);
});

test('fit preserves all content, fill covers the screen, and pan is bounded', () => {
  for (const [w,h] of [[390,844],[700,604],[930,421],[225,330]]) {
    for (const [sw,sh] of [[1086,1448],[701,1003],[1080,1920],[1280,720],[500,500]]) {
      const fit=stageLayout(w,h,sw,sh,1);
      assert.ok(fit.width <= w+.001 && fit.height <= h+.001);
      assert.ok(Math.abs(fit.width / fit.height - sw / sh) < .0001);
      const fill=stageLayout(w,h,sw,sh,'fill');
      assert.ok(fill.width >= w-.001 && fill.height >= h-.001);
      assert.ok(Math.abs(fill.width / fill.height - sw / sh)<.0001);
      const dragged=stageLayout(w,h,sw,sh,'fill',{x:10000,y:-10000});
      assert.ok(dragged.left<=.01 && dragged.top<=.01);
      assert.ok(dragged.left+dragged.width>=w-.01 && dragged.top+dragged.height>=h-.01);
    }
  }
  assert.ok(fitWindow({width:700,height:604,photoAspect:.7}).width >= 240);
});

test('video preparation overlaps dialing, reuses one job, cancels on close and never reuses another photo or owner',async()=>{
  const jobs:AbortSignal[]=[];
  const loader=async(url:string,signal:AbortSignal)=>{jobs.push(signal);return url;};
  const prep=videoPreparation(loader);
  const first=prep.get('one','user');
  assert.equal(jobs.length,1);
  assert.equal(prep.get('one','user'),first);
  assert.equal(await first,'one');
  await prep.get('two','user');
  assert.ok(jobs[0].aborted);
  await prep.get('two','other');
  assert.ok(jobs[1].aborted);
  prep.clear();
  assert.ok(jobs[2].aborted);
  await prep.get('two','other');
  assert.equal(jobs.length,4);
});

test('dial time includes voice authentication, while video setup only counts renderer startup', async () => {
  let time = 100;
  const prep = videoPreparation(async image => image, () => time);
  await prep.get('photo', 'user');
  time += 3200;
  await prep.get('photo', 'user');
  const times = videoTimings(prep.startedAt, () => time);
  assert.equal(times.stats().dialMs, undefined);
  time += 4900;
  times.frame();
  time += 200;
  times.frame(); // activation retried while waiting for the agent audio track
  assert.equal(times.stats().firstFrameMs, 4900);
  assert.equal(times.stats().dialMs, 8100);
  await prep.get('photo', 'another user');
  assert.equal(prep.startedAt, time);
  prep.clear();
  assert.equal(prep.startedAt, undefined);
});

test('only acknowledged cues have a round trip and standalone previews have no dial time', () => {
  let time = 0;
  const times = videoTimings(undefined, () => time);
  times.frame();
  assert.equal(times.stats().dialMs, undefined);
  times.sendCue();
  time += 143;
  times.acceptCue();
  time += 900;
  assert.equal(times.stats().cueMs, 143);
  times.sendCue();
  assert.equal(times.stats().cueMs, undefined);
});

test('the original performer stream stays intact and manual mode only touches a private copy',()=>{
  const audio={kind:'audio'},video={kind:'video'};
  const tracks=[video,audio] as unknown as MediaStreamTrack[];
  const shared={getTracks:()=>tracks} as MediaStream;
  const source={getTracks:()=>tracks} as MediaStream;
  assert.equal(pairedPlaybackStream(source,shared),shared);
  assert.equal(pairedPlaybackStream(source),source);
  const mixed={getTracks:()=>[...tracks,{kind:'audio'}]} as MediaStream;
  assert.equal(pairedPlaybackStream(source,mixed),source);
  assert.equal(pairedPlaybackStream(source,{getTracks:()=>[tracks[1],{}]} as MediaStream),source);
});

test('photo decode and face detector initialization overlap and the detector is always released',async()=>{
  const { withPortraitDetector }=await import('./portraitSetup');
  for(const outcome of ['success','invalid','cancel'] as const){
    let imageStarted = false, detectorStarted = false, closes = 0, detections = 0;
    let finish!: () => void;
    const controller=new AbortController();
    const pending=withPortraitDetector(
      async()=>{imageStarted=true; await new Promise<void>(r=>{finish=r;}); if(outcome==='invalid')throw Error('decode failed'); return 'portrait';},
      async()=>{detectorStarted=true; return {close(){closes++;},valid:true};},
      async(image,model)=>{detections++;assert.equal(model.valid,true);return image;}, controller.signal,
    );
    assert.ok(imageStarted && detectorStarted);
    if(outcome==='cancel')controller.abort();
    finish();
    if(outcome==='success')assert.equal(await pending,'portrait');
    else await assert.rejects(pending,outcome==='invalid'?/decode failed/:/abort/i);
    assert.equal(closes,1);
    assert.equal(detections,outcome==='success'?1:0);
  }
});

test('abandoned photo does not wait for a slow detector and releases it when it arrives',async()=>{
  const { withPortraitDetector }=await import('./portraitSetup');
  let closeCount=0, release!:()=>void;
  const pending=withPortraitDetector(
    async()=>{throw Error('bad link');},
    async()=>{await new Promise<void>(r=>{release=r;});return {close(){closeCount++;}};},
    async()=>assert.fail('must not process invalid photos'),new AbortController().signal,
  );
  await assert.rejects(pending,/bad link/);
  release();
  await new Promise(r=>setImmediate(r));
  assert.equal(closeCount,1);
});

test('a cold portrait can finish after 26 seconds without enabling a second session', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const { watchVideoSetup } = await import('./videoSetup');
  const messages:string[] = [], failures:string[] = [];
  const prep = videoPreparation(async (_image, _signal, _owner, step) => {
    step('photo');
    await new Promise(resolve => setTimeout(resolve,26000));
    return 'validated';
  });
  const first=prep.get('photo','owner');
  const stop=watchVideoSetup(()=>prep.step, message=>messages.push(message), error=>failures.push(error));
  t.mock.timers.tick(16000);
  assert.match(messages.at(-1)!,/photo/i);
  assert.deepEqual(failures,[]);
  t.mock.timers.tick(10000);
  assert.equal(await first,'validated');
  stop();
  t.mock.timers.tick(35000);
  assert.deepEqual(failures,[]);
  assert.equal(prep.get('photo','owner'),first);
});

test('a stuck setup reports the source, cancels the job, and a retry gets a fresh attempt',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const { watchVideoSetup } = await import('./videoSetup');
  const calls: AbortSignal[]=[];
  let oldStep!: (value:'photo')=>void;
  const prep=videoPreparation(async (_image,signal,_owner,step)=>{
    calls.push(signal);
    if(calls.length===1){oldStep=step;step('photo');return new Promise<string>(()=>{});}
    step('access');
    return 'ready';
  });
  prep.get('same','owner');
  const failures:string[]=[];
  const stop=watchVideoSetup(()=>prep.step,()=>{},error=>{failures.push(error);prep.clear();});
  t.mock.timers.tick(36000);
  assert.equal(failures.length,1);
  assert.match(failures[0],/photo/i);
  assert.ok(calls[0].aborted);
  stop();
  const second=prep.get('same','owner');
  oldStep('photo');
  assert.equal(prep.step,'access','a stale update must not affect the retry');
  assert.equal(await second,'ready');
  assert.equal(calls.length,2);
});

test('start the vision runtime without waiting for the model body and cancel failed downloads',async()=>{
  const { loadFaceModel }=await import('./portraitSetup');
  let end!:()=>void, canceled=false;
  const body=new ReadableStream<Uint8Array>({
    start(controller){end=()=>{controller.enqueue(Uint8Array.of(1,2,3));controller.close();};},
    cancel(){canceled=true;},
  });
  const signal=new AbortController().signal;
  const model=await loadFaceModel(signal,async reader=>{
    end();
    return (await reader.read()).value;
  },async()=>new Response(body));
  assert.deepEqual(model,Uint8Array.of(1,2,3));
  await assert.rejects(loadFaceModel(signal,async()=>{throw Error('runtime failed');},
    async()=>new Response(new ReadableStream<Uint8Array>({cancel(){canceled=true;}}))),/runtime failed/);
  assert.equal(canceled,true);
  await assert.rejects(loadFaceModel(signal,async()=>assert.fail('must not open'),async()=>new Response('',{status:503})),/photo/i);
});

test('only a quick call preflight or a good network estimate permits the short renderer buffer',()=>{
  assert.ok(fastRelay(93));
  assert.ok(fastRelay(320,{effectiveType:'4g',rtt:50,downlink:8}));
  assert.equal(fastRelay(500),false);
  assert.equal(fastRelay(0),false);
  assert.equal(fastRelay(54,{saveData:true}),false);
  assert.equal(fastRelay(54,{effectiveType:'3g'}),false);
  assert.equal(fastRelay(54,{rtt:220}),false);
  assert.equal(fastRelay(54,{downlink:.1}),false);
});

test('a close portrait directs movement to the shoulders without cropping or sending landmarks',async()=>{
  const {closePortrait}=await import('./videoSetup');
  assert.equal(closePortrait(600,75,335),true);
  assert.equal(closePortrait(1200,160,650),true);
  assert.equal(closePortrait(1200,100,330),false);
  assert.equal(closePortrait(600,NaN,40),true);
});

test('early media handshake starts before the socket is ready and works across split chunks',async()=>{
  const {readAvatarSession}=await import('./avatarSession');
  const encoder=new TextEncoder();
  let started!:()=>void, controller!:ReadableStreamDefaultController<Uint8Array>;
  const waiting=new Promise<void>(resolve=>{started=resolve;});
  const response=new Response(new ReadableStream<Uint8Array>({start(c){controller=c;}}),
    {headers:{'Content-Type':'application/x-ndjson; charset=utf-8'}});
  const joins:string[]=[];
  const session=readAvatarSession(response,(url,token)=>{joins.push(url+token);started();});
  controller.enqueue(encoder.encode('{"url":"wss://call.invalid",'));
  controller.enqueue(encoder.encode('"token":"viewer"}\n{"soc'));
  await Promise.race([waiting,session]);
  assert.deepEqual(joins,['wss://call.invalidviewer']);
  controller.enqueue(encoder.encode('ket":"wss://socket.invalid","audioSampleRate":24000}\n'));
  controller.close();
  assert.equal((await session).audioSampleRate,24000);
  assert.equal(joins.length,1);
});

test('single-response servers still join once and failed or truncated starts never redial',async()=>{
  const {readAvatarSession}=await import('./avatarSession');
  const viewer={url:'wss://call.invalid',token:'guest'};
  let count=0;
  const join=()=>{count++;};
  const old=await readAvatarSession(Response.json({...viewer,socket:'wss://socket.invalid'}),join);
  assert.equal(old.socket,'wss://socket.invalid');
  assert.equal(count,1);
  for(const tail of ['', '{"error":true}\n','{"socket":"wrong"}']){
    const response=new Response(JSON.stringify(viewer)+'\n'+tail,{headers:{'Content-Type':'application/x-ndjson'}});
    await assert.rejects(readAvatarSession(response,join));
  }
  assert.equal(count,4);
});

test('show renderer setup separately from the remaining media and paint wait',()=>{
  let t=10;
  const time=videoTimings(0,()=>t);
  t=210;
  time.sessionReady();
  t=610;
  time.sessionReady();
  time.frame();
  assert.equal(time.stats().sessionMs,200);
  assert.equal(time.stats().streamMs,400);
  assert.equal(time.stats().firstFrameMs,600);
});

test('photo time runs in parallel with voice setup, never added to elapsed time or attributed to a retry', () => {
  const t = videoTimings(100, () => 950, 740);
  t.frame();
  assert.equal(t.stats().photoMs, 640);
  assert.equal(t.stats().dialMs, 850);
  assert.equal(videoTimings(900, () => 950, 740).stats().photoMs, undefined);
  assert.equal(videoTimings(undefined, () => 950).stats().photoMs, undefined);
});

test('a stale video import explains how to get the latest player without reloading a live voice call', async () => {
  const { videoSetupError } = await import('./videoSetup');
  const stale = videoSetupError(new Error('Failed to fetch dynamically imported module: https://example.invalid/assets/portrait-abcd.js'));
  assert.match(stale, /refresh/i);
  assert.doesNotMatch(stale, /assets/);
  assert.equal(videoSetupError(new Error('Bad photo')), 'Bad photo');
});

test('only an unused detector can be prepared ahead of dialing and it expires without a photo',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const { standbyDetector } = await import('./portraitSetup');
  let created=0, closed=0;
  const standby=standbyDetector(async()=>({id:++created,close(){closed++;}}));
  standby.warm();
  standby.warm();
  assert.equal(created,1);
  const first=await standby.take(new AbortController().signal);
  const next=await standby.take(new AbortController().signal);
  assert.equal(first.id,1);
  assert.equal(next.id,2);
  standby.warm();
  t.mock.timers.tick(60000);
  await Promise.resolve();
  assert.equal(closed,1,'expires only the unused checker');
  assert.equal((await standby.take(new AbortController().signal)).id,4);
});

test('an aborted dial releases a claimed detector, and a preflight failure cannot poison a retry',async()=>{
  const {standbyDetector}=await import('./portraitSetup');
  let created=0,closed=0;
  const standby=standbyDetector(async()=>{
    if(++created===1)throw Error('offline');
    return {close(){closed++;}};
  });
  standby.warm();
  const abort=new AbortController();
  const detector=await standby.take(abort.signal);
  detector.close();
  assert.equal(created,2);
  standby.warm();
  const pending=standby.take(abort.signal);
  abort.abort();
  await assert.rejects(pending);
  assert.equal(closed,2);
});
