import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateDelay, LipSyncCheck, quietAdjustment, type Sample } from './lipSync';
import { voiceDelay, speechLeadIn } from './voiceDelay';

function greeting(first: number, second = first) {
  const sound: Sample[] = [], mouth: Sample[] = [];
  const peaks = [330, 630, 840, 1350, 1490, 1670, 2120, 2350, 2860, 2990, 3140, 3670, 3900];
  const amplitude = (time: number) => peaks.reduce((v, peak) => Math.max(v, 1 - Math.abs(peak - time) / 110), 0);
  for (let t = 0; t < 5800; t += 16) sound.push([t, amplitude(t) * .15]);
  for (let t = 0; t < 5800; t += 40) {
    const time = t + 4 * Math.sin(t);
    const level = amplitude(time - (time < 2200 + first ? first : second));
    mouth.push([time, .04 + .2 * Math.sqrt(level) + .007 * Math.cos(t)]);
  }
  return { sound, mouth };
}

test('manual sync checks sample the speaker output and never disconnect playback',async()=>{
  const { tapForCheck }=await import('./liveTimingCheck');
  const events:string[]=[];
  const analyser={};
  const ctx={createAnalyser:()=>analyser,createMediaStreamSource(){throw Error('wrong audio route')}};
  const output={connect(to:unknown){assert.equal(to,analyser);events.push('tap')},disconnect(to:unknown){
    assert.equal(to,analyser);events.push('release');
  }};
  const tap=tapForCheck(ctx as any,{} as MediaStream,output as any);
  assert.equal(tap.analyser,analyser);
  tap.close();
  assert.deepEqual(events,['tap','release']);
});

test('a live timing check distinguishes early voice from early video and declines an unstable answer',async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  for(const lag of [-120,0,180]){
    const {sound,mouth}=greeting(lag);
    const result=checkResult(sound,mouth);
    assert.match(result,lag===0?/aligned/i:lag>0?/voice leads/i:/video leads/i);
  }
  const {sound,mouth}=greeting(40,480);
  assert.match(checkResult(sound,mouth),/inconclusive/i);
  assert.match(checkResult([],[]),/inconclusive/i);
});

for (const lag of [0, 20, 400, 780, 1200]) {
  test('estimate a consistent ' + lag + ' ms voice lead over several phrases', () => {
    const { sound, mouth } = greeting(lag);
    const estimate = estimateDelay(sound, mouth);
    assert.ok(estimate !== undefined && Math.abs(estimate - lag) <= 20);
    assert.equal(voiceDelay(estimate), estimate);
  });
}

test('do not guess from missing landmarks, a still face, silence or a changing offset', () => {
  const { sound, mouth } = greeting(40, 480);
  assert.equal(estimateDelay(sound, mouth), undefined);
  assert.equal(estimateDelay(sound, mouth.slice(0, 8)), undefined);
  assert.equal(estimateDelay([], mouth), undefined);
  assert.equal(estimateDelay(sound, mouth.map(([t]) => [t, 0.1])), undefined);
  assert.equal(estimateDelay(sound.map(([t]) => [t, 0]), mouth), undefined);
});

test('short pauses in buffered audio allow partial changes without cutting through speech', () => {
  const samples: Sample[] = Array.from({ length: 81 }, (_, i) => [i * 10, i >= 24 && i <= 42 ? 0 : .1]);
  const partial = quietAdjustment(samples, 800, 500, 200);
  assert.ok(partial <= 450 && partial >= 380);
  assert.equal(quietAdjustment(samples, 800, 200, 500), 200);
  assert.equal(quietAdjustment([], 800, 500, 200), 500);
});

test('follow a changing lead through pauses without changing timing inside words', () => {
  let current = 0, offset = 0;
  const history: Sample[] = [];
  const shifts: number[] = [];
  const check = new LipSyncCheck({
    current: () => current,
    apply: ms => {
      const when = history[history.length - 1][0];
      assert.ok(history.every(([t, level]) => when - t < Math.min(current, ms) ||
        when - t > Math.max(current, ms) || level < .003));
      current = ms;
      shifts.push(ms);
    },
  });
  for (const target of [100, 100, 260, 260, 260]) {
    const { sound, mouth } = greeting(target);
    let j = 0;
    for (const [t, level] of sound) {
      while (j < mouth.length && mouth[j][0] <= t) {
        const [at, aperture] = mouth[j++];
        check.opening(at + offset, aperture);
      }
      history.push([t + offset, level]);
      check.level(t + offset, level);
    }
    // Correct during the first phrase at the new offset, before the old
    // ten-second history has rolled out of the estimator.
    if (target === 260) assert.ok(Math.abs(current - target) <= 20, 'Stale delay ' + current);
    offset += 5808;
  }
  assert.ok(shifts.some(ms => Math.abs(ms - 100) <= 20));
  assert.ok(Math.abs(current - 260) <= 20);
});

test('a late voice and a motionless video never trigger auto sync', () => {
  const { sound, mouth } = greeting(-200);
  assert.equal(estimateDelay(sound, mouth), undefined);
  const check = new LipSyncCheck({ current: () => 0, apply: () => assert.fail() });
  sound.forEach(([t, level]) => { check.opening(t, .07); check.level(t, level); });
  assert.equal(check.result().suggested, undefined);
});

test('discard old timing on a new turn and settle the opening buffer only in a pause', () => {
  let delay = 0;
  const check = new LipSyncCheck({ current: () => delay, apply: ms => { delay = ms; } });
  const { sound, mouth } = greeting(540);
  let i = 0;
  for (const [time, rms] of sound) {
    while (i < mouth.length && mouth[i][0] <= time) check.opening(...mouth[i++]);
    check.level(time, rms);
  }
  assert.ok(Math.abs(delay - 540) <= 20);
  check.beginReply();
  assert.equal(check.result().suggested, undefined);
  delay = 1050;
  for (let t = 8000; t < 9500; t += 20) {
    if (t === 8900) check.settleOpening(820);
    check.level(t, .12);
    assert.equal(delay, 1050);
  }
  for (let t = 9500; t <= 10600; t += 20) check.level(t, 0);
  assert.equal(delay, 820);
});

test('follow a growing video queue across pauses without treating one late frame as drift', () => {
  let delay = 500;
  const check = new LipSyncCheck({ current: () => delay, apply: ms => { delay = ms; } });
  for (let t = 0; t <= 3000; t += 20) {
    const queue = t === 800 ? 900 : t < 1200 ? 90 : 270;
    check.opening(t, .1, queue);
    if (t === 600) check.settleOpening(500);
    check.level(t, t < 1300 ? .1 : 0);
    if (t < 1800) assert.equal(delay, 500);
  }
  // A partial adjustment within the 20 ms dead band is left alone.
  assert.ok(Math.abs(delay - 680) < 20);
});

test('auto sync holds back speech across a 35-second reply without accumulating delay', () => {
  let current = speechLeadIn;
  const check = new LipSyncCheck({
    leadIn: speechLeadIn,
    current: () => current,
    apply: value => { current = value; },
  });
  // A short voice lead, then a larger network delay and a return to normal.
  for (const [i, lead] of [25, 25, 90, 90, 25, 25].entries()) {
    const { sound, mouth } = greeting(lead);
    let j = 0;
    for (const [t, level] of sound) {
      while (j < mouth.length && mouth[j][0] <= t) {
        const [at, opening] = mouth[j++];
        check.opening(i * 5808 + at, opening);
      }
      check.level(i * 5808 + t, level);
    }
    assert.ok(Math.abs(current - lead - speechLeadIn) <= 15, 'phrase ' + i + ' at ' + current);
  }
});

test('a consistently late voice removes the old audio hold, then delays only the picture during pauses', () => {
  let current = 235;
  const steps: number[] = [];
  const sync = new LipSyncCheck({
    leadIn: speechLeadIn,
    current: () => current,
    apply: ms => { current = ms; steps.push(ms); },
  });
  const { sound, mouth } = greeting(-200);
  let i = 0;
  for (const [time, level] of sound) {
    while (i < mouth.length && mouth[i][0] <= time) sync.opening(...mouth[i++]);
    sync.level(time, level);
  }
  assert.ok(steps.every(ms => ms < 235));
  assert.ok(Math.abs(current - (-200 + speechLeadIn)) <= 15, 'Expected a picture delay, got ' + current);
  assert.match(sync.result().message, /video delay/);
});

test('a stale opening or a frozen picture cannot pin the rest of a reply to a large delay', () => {
  let current = 390;
  const sync = new LipSyncCheck({leadIn: speechLeadIn, current: () => current, apply: ms => { current = ms; }});
  sync.level(0, .1);
  sync.settleOpening(235);
  for (let t = 20; t < 4400; t += 20) sync.level(t, .1);
  assert.equal(current, 390);
  for (let t = 4400; t < 5200; t += 20) sync.level(t, 0);
  assert.equal(current, speechLeadIn);
  current = 235;
  sync.afterStall();
  for (let t = 6000; t < 7000; t += 20) sync.level(t, .1);
  assert.equal(current, 235);
  for (let t = 7000; t < 7800; t += 20) sync.level(t, 0);
  assert.equal(current, speechLeadIn);
});

test('changing the picture offset never skips an audible fragment', () => {
  const sound: Sample[] = Array.from({length: 81}, (_, i) => [i*10, i < 58 ? .1 : 0]);
  assert.equal(quietAdjustment(sound, 800, 300, -150), 300);
  assert.equal(quietAdjustment(sound, 800, 150, -150), -150);
  assert.equal(quietAdjustment(sound, 800, -150, 100), 100);
  assert.equal(quietAdjustment([[10, .1], [20, .1]], 20, -150, 100), -150);
});

test('when video comes back during silence, clear the previous hold before the next word', () => {
  let current = 235;
  const sync = new LipSyncCheck({leadIn: speechLeadIn, current: () => current, apply: ms => { current = ms; }});
  sync.afterStall();
  for (let t = 0; t < 200; t += 20) sync.level(t, 0);
  assert.equal(current, 235);
  for (let t = 200; t < 500; t += 20) sync.level(t, 0);
  assert.equal(current, speechLeadIn);
});

test('a brief stall preserves a confirmed correction but a long outage starts fresh', () => {
  for (const gap of [800, 9000]) {
    let current = 40;
    const sync = new LipSyncCheck({leadIn: speechLeadIn, current: () => current, apply: ms => { current = ms; }});
    const {sound, mouth} = greeting(-200);
    let i = 0;
    for (const [time, level] of sound) {
      while (i < mouth.length && mouth[i][0] <= time) sync.opening(...mouth[i++]);
      sync.level(time, level);
    }
    const previous = current;
    assert.ok(Math.abs(previous - (-200 + speechLeadIn)) <= 15);
    sync.afterStall();
    for (let t = 5800; t < 6800; t += 16) sync.level(t + gap, 0);
    assert.equal(current, gap === 800 ? previous : speechLeadIn);
    assert.equal(sync.result().suggested, gap === 800 ? undefined : speechLeadIn);
  }
});

test('a shrinking receive queue alone cannot put the voice ahead of the lips', () => {
  let current = 300;
  const sync = new LipSyncCheck({ leadIn: speechLeadIn, current: () => current, apply: ms => { current = ms; } });
  for (let t = 0; t <= 5000; t += 20) {
    sync.opening(t, .05, t < 600 ? 300 : 45);
    if (t === 300) sync.settleOpening(130);
    sync.level(t, t < 650 || (t > 1800 && t < 3600) ? .1 : 0);
    assert.ok(current >= speechLeadIn, 'unconfirmed offset ' + current + ' at ' + t);
  }
  assert.equal(current, speechLeadIn);
});

test('a queue drop at the end of speech cannot reverse a confirmed voice delay on stale samples', () => {
  const { sound, mouth } = greeting(40);
  let current = speechLeadIn, i = 0;
  const sync = new LipSyncCheck({leadIn: speechLeadIn, current: () => current, apply: ms => { current = ms; }});
  for (const [t, level] of sound) {
    while (i < mouth.length && mouth[i][0] <= t) {
      const [time, aperture] = mouth[i++];
      sync.opening(time, aperture, time < 4400 ? 300 : 45);
    }
    sync.level(t, level);
    if (t === 4320) assert.ok(current > speechLeadIn);
    assert.ok(current >= speechLeadIn, 'offset reversed at ' + t + ' to ' + current);
  }
  assert.ok((sync.result().suggested ?? 0) >= speechLeadIn);
});

test('live checks correct the measured remainder once, including an overlong saved voice delay',async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  for(const [actual,applied,direction] of [[180,65,/voice leads/i],[60,500,/video leads/i],[-120,65,/video leads/i],[80,-260,/voice leads/i]] as const){
    const {sound,mouth}=greeting(actual);
    const suggestions:number[]=[];
    const message=checkResult(sound.map(([t,v]):Sample=>[t+Math.max(0,applied),v]),
      mouth.map(([t,v]):Sample=>[t+Math.max(0,-applied),v]),applied,ms=>suggestions.push(ms));
    assert.match(message,direction);
    assert.equal(suggestions.length,1);
    assert.ok(Math.abs(suggestions[0]-actual)<=10,JSON.stringify({actual,applied,suggestions}));
  }
});

test('uncertain measurements and timing within one video frame leave manual timing alone',async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  const suggestions:number[]=[];
  for(const {sound,mouth} of [greeting(60),greeting(40,480),{sound:[],mouth:[]}]){
    checkResult(sound.map(([t,v]):Sample=>[t+65,v]),mouth,65,ms=>suggestions.push(ms));
  }
  assert.deepEqual(suggestions,[]);
});

test('a large picture lead cannot be mistaken for a later syllable in the opposite direction',async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  const {sound,mouth}=greeting(-480);
  const suggestions:number[]=[];
  const result=checkResult(sound,mouth,0,ms=>suggestions.push(ms));
  assert.match(result,/video leads/i);
  assert.ok(suggestions[0] <= -460 && suggestions[0] >= -500);
  const outside=greeting(-590);
  assert.equal(estimateDelay(outside.sound,outside.mouth,true),undefined);
});

test('independent phrases agree on timing despite a silent smile between them',()=>{
  function sample(secondLag:number) {
    const one=greeting(140), two=greeting(secondLag);
    const sound=one.sound.concat(two.sound.map(([t,v]):Sample=>[t+5800,v]));
    const mouth=one.mouth.concat(two.mouth.map(([t,v]):Sample=>[t+5800,v]));
    // Long open smile while the voice is silent, inside the first clip's quiet tail.
    for(const x of mouth) if(x[0]>4350 && x[0]<5900)x[1]=.39;
    return estimateDelay(sound,mouth,true);
  }
  assert.ok(Math.abs((sample(140)??-999)-140)<=15);
  assert.equal(sample(500),undefined,'do not recommend one correction when phrases disagree');
});

test('sync checks identify missing evidence rather than offering an arbitrary correction',async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  const {sound,mouth}=greeting(120);
  assert.match(checkResult([],mouth),/speech/i);
  assert.match(checkResult(sound,[]),/face|mouth|lips/i);
  assert.match(checkResult(sound,sound.map(([t]):Sample=>[t,.05])),/mouth|lips/i);
});

test('live timing allows for a late start but remains bounded if no one speaks',async()=>{
  const {timingWindow}=await import('./liveTimingCheck');
  const late=timingWindow(500);
  assert.equal(late(6100,0),false);
  assert.equal(late(6500,.03),false);
  assert.equal(late(8520,0),false);
  assert.equal(late(14499,0),false);
  assert.equal(late(14500,0),true);
  const silent=timingWindow(0);
  assert.equal(silent(14000,0),true);
  const immediate=timingWindow(0);
  immediate(100,.02);
  assert.equal(immediate(8100,.04),true);
});

function expressiveSpeech(lag:number, lastLag=lag) {
  const sound:Sample[]=[], mouth:Sample[]=[];
  // A moving baseline (smile, then concern) masks syllables for the
  // whole-level correlation. The short rises and falls stay in time.
  const syllables=Array.from({length:31},(_,i)=>[320+i*237+73*Math.sin(i*31.11),.65+.32*Math.cos(i*2.13)]);
  const envelope=(t:number)=>syllables.reduce((v,[at,h])=>Math.max(v,h*(1-Math.abs(at-t)/116)),0);
  for(let t=0;t<8000;t+=24) sound.push([t,envelope(t)**2*.15]);
  for(let t=0;t<8000;t+=40){
    const smile=.14+.13*Math.sin(t/1240);
    mouth.push([t,smile+.1*envelope(t-(t<3950?lag:lastLag))]);
  }
  return {sound,mouth};
}

test('manual checks can distinguish voice and picture leads under a changing expression',async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  for(const expected of [170,-220,0]){
    const {sound,mouth}=expressiveSpeech(expected);
    assert.equal(estimateDelay(sound,mouth,true),undefined);
    const suggested:number[]=[];
    const result=checkResult(sound,mouth,0,v=>suggested.push(v));
    if(!expected){
      assert.match(result,/aligned/);
      assert.equal(suggested.length,0);
    }else{
      assert.match(result,expected>0?/Voice leads/:/Video leads/);
      assert.ok(Math.abs(suggested[0]-expected)<=20);
    }
  }
});

test('manual checks stay inconclusive for changing lag, long tracking gaps and repetitive movements',async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  const shifted=expressiveSpeech(120,470), good=expressiveSpeech(80);
  const periodic=good.sound.map(([t]):Sample=>[t,.08*(1+Math.sin(t*Math.PI/160))]);
  const cases=[shifted,{sound:good.sound,mouth:good.mouth.filter(([t])=>t<2600||t>5250)},
    {sound:periodic,mouth:periodic.map(([t,v]):Sample=>[t,.2+.16*Math.cos(t/1100)+v])}];
  for(const {sound,mouth} of cases){
    assert.match(checkResult(sound,mouth,0,()=>assert.fail('unstable recommendation')),/inconclusive/i);
  }
});

test('confirmed live measurements replace the opening allowance, including on a long reply',()=>{
  let current=speechLeadIn;
  const sync=new LipSyncCheck({leadIn:speechLeadIn,measuredLeadIn:0,current:()=>current,apply:ms=>{current=ms;}});
  for(const [i,lead] of [30,30,100,100,30,30].entries()){
    const {sound,mouth}=greeting(lead);
    let j=0;
    for(const [t,v] of sound){
      while(j<mouth.length && mouth[j][0]<=t){
        const [at,open]=mouth[j++];
        sync.opening(i*5808+at,open);
      }
      sync.level(i*5808+t,v);
    }
    assert.ok(Math.abs(current-lead)<=15,'measured '+lead+', applied '+current);
  }
});

test('a large or reversed live correction needs another independent reply on the same settings',async()=>{
  const {timingConsensus}=await import('./liveTimingCheck');
  const confirm=timingConsensus();
  assert.equal(confirm(1,65,-150),undefined);
  assert.equal(confirm(1,65,-150),undefined);
  assert.equal(confirm(2,65,125),undefined,'conflicting measurements');
  assert.equal(confirm(3,65,135),130);
  assert.equal(confirm(4,65,-150),undefined);
  assert.equal(confirm(5,0,-140),undefined,'different starting offset');
  assert.equal(confirm(6,0,-130),-135);
  assert.equal(confirm(7,65,120),120);
  assert.equal(confirm(8,65,-15),undefined);
  confirm(9,65,undefined);
  assert.equal(confirm(10,65,-15),undefined,'uncertain or aligned checks clear pending changes');
});

test('automatic tracking cannot reverse playback by counting the same short tail twice during silence',()=>{
  let current=speechLeadIn;
  const sync=new LipSyncCheck({leadIn:speechLeadIn,measuredLeadIn:0,current:()=>current,apply:ms=>{current=ms;}});
  const {sound,mouth}=greeting(-150);
  let i=0;
  for (const [t,v] of sound) {
    while (i<mouth.length && mouth[i][0]<=t) {
      const [at,aperture]=mouth[i++];
      sync.opening(at,at<1650?aperture:.04);
    }
    sync.level(t,t<1800?v:0);
  }
  assert.equal(current,speechLeadIn);
});

test('a long wait for speech cannot hide matching syllables or move the presentation clock', async()=>{
  const {checkResult}=await import('./liveTimingCheck');
  const pause=5500;
  const {sound,mouth}=expressiveSpeech(140);
  const quiet=Array.from({length:220},(_,i):Sample=>[i*25,0]);
  const still=Array.from({length:137},(_,i):Sample=>[i*40,.14]);
  const heard=[...quiet,...sound.map(([t,v]):Sample=>[t+pause+65,v])];
  const seen=[...still,...mouth.map(([t,v]):Sample=>[t+pause,v])];
  const targets:number[]=[];
  assert.match(checkResult(heard,seen,65,ms=>targets.push(ms)),/Voice leads/);
  assert.ok(Math.abs(targets[0]-140)<=20);
});

test('motion and loudness must agree across the reply, even with a changing resting pose', async()=>{
  const {speechAgreement}=await import('./motionDelay');
  for(const lag of [-230,0,160]){
    const {sound,mouth}=expressiveSpeech(lag);
    const clear=mouth.map(([t,v]):Sample=>[t,v-.1*Math.sin(t/1240)]);
    assert.ok(Math.abs((speechAgreement(sound,clear)??Infinity)-lag)<=20);
    assert.equal(speechAgreement(sound,clear.filter(([t])=>t<2300||t>5200)),undefined);
    assert.equal(speechAgreement(sound,clear.map(([t],i)=>[t,clear[clear.length-1-i][1]])),undefined);
    assert.equal(speechAgreement(sound,clear.map(([t]):Sample=>[t,.1])),undefined);
    const drifting=expressiveSpeech(lag,lag+320);
    assert.equal(speechAgreement(sound,drifting.mouth.map(([t,v]):Sample=>[t,v-.1*Math.sin(t/1240)])),undefined);
  }
});

test('a picture hold cannot erase the visible end of a word during a shorter pause',()=>{
  const samples:Sample[]=Array.from({length:100},(_,i)=>[10*i,i<80 ? .07 : 0]);
  assert.equal(quietAdjustment(samples,990,-350,0),-350);
  assert.equal(quietAdjustment(samples,990,-350,-100),-350);
  assert.equal(quietAdjustment(samples,990,-100,-400),-100);
});

test('large corrections require more than one loud phrase against unrelated movement',()=>{
  const {sound,mouth}=greeting(890);
  const noisy=mouth.map(([t,v],i):Sample=>[t,v+.094*Math.sin(i*4.79)]);
  assert.equal(estimateDelay(sound,noisy,true),undefined);
});

test('Track lips checks the latest stable output against shown frames without turning corrections into scores', async () => {
  const { trackedResult } = await import('./liveTimingCheck');
  const { sound, mouth } = greeting(0);
  // First half leads by a different amount. Only the final setting is under test.
  const previous: Sample[] = sound.map(([t, v]) => [t - 6200, v]);
  const oldMouth: Sample[] = mouth.map(([t, v]) => [t - 6000, v]);
  for (const delay of [0, 80, -105]) {
    const appliedVoice = Math.max(0, delay);
    const input = [...previous, ...sound.map(([t,v]): Sample => [t + appliedVoice, v])];
    const incoming = [...oldMouth, ...mouth.map(([t,v]): Sample => [t + delay, v])];
    const shown = (time: number) => time + Math.max(0, -delay);
    assert.match(trackedResult(input, incoming, delay, 0, shown), /aligned/i);
    assert.match(trackedResult(input, incoming, delay, 3700, shown), /inconclusive/i);
    if (delay < 0) assert.match(trackedResult(input, incoming, delay, 0, () => undefined), /inconclusive/i);
  }
  for (const lag of [-130,150]) {
    const observed = greeting(lag);
    assert.match(trackedResult(observed.sound, observed.mouth, 0, -Infinity, () => undefined),
      lag < 0 ? /video leads/i : /voice leads/i);
  }
});

test('an adaptive check borrows the active tracker and releases both taps on cancel without suggesting a delay', async () => {
  const { checkLiveTiming } = await import('./liveTimingCheck');
  const abort = new AbortController();
  const meter = {};
  const events: string[] = [];
  const clock = { state: 'running', sampleRate: 48000, createAnalyser: () => meter } as unknown as AudioContext;
  const output = {
    connect(node: unknown) { assert.equal(node, meter); events.push('listen'); },
    disconnect(node: unknown) { assert.equal(node, meter); events.push('disconnect'); },
  } as unknown as AudioNode;
  const check = checkLiveTiming({} as HTMLVideoElement, {} as MediaStream, clock,
    abort.signal, () => true, output, at => at, 80, () => assert.fail('read-only check'), () => 1, {
      subscribe(sample) {
        sample(140, .06);
        events.push('observe');
        return () => events.push('unsubscribe');
      },
      changedAt: () => 0, offset: () => 80,
    });
  assert.deepEqual(events, ['listen', 'observe']);
  abort.abort();
  assert.match(await check, /interrupted/i);
  assert.deepEqual(events, ['listen', 'observe', 'disconnect', 'unsubscribe']);
});

test('Track lips gives a changed offset the remaining test time, with one hard deadline', async () => {
  const { timingWindow } = await import('./liveTimingCheck');
  const check = timingWindow(1000);
  assert.equal(check(2200,.03,1250),false);
  assert.equal(check(9000,.02,1250),false);
  assert.equal(check(10200,.02,9900),false,'the old countdown cannot finish the new sample');
  assert.equal(check(14999,.06,9900),false);
  assert.equal(check(15000,.02,14999),true,'continuous changes cannot extend the test indefinitely');
  const early = timingWindow(0);
  early(400,.1);
  early(1800,0,1700);
  early(2000,.08,1700);
  assert.equal(early(8400,.06,1700),false);
  assert.equal(early(10000,.02,1700),true);
});

test('a late correction explains missing current evidence without passing the previous offset', async () => {
  const { trackedResult } = await import('./liveTimingCheck');
  const { sound, mouth } = greeting(0);
  assert.match(trackedResult(sound, mouth, 80, 3600, t => t), /timing changed/i);
  assert.match(trackedResult(sound, mouth, -70, 4400, t => t), /timing changed/i);
  assert.match(trackedResult([], mouth, 0, 0, t => t), /too little speech/i);
  assert.match(trackedResult(sound, mouth, 0, 500, t => t), /aligned/i);
});
