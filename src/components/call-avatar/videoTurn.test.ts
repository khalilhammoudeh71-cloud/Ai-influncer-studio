import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { frameGeometry, VideoTurn } from './videoTurn';
import {
  AvatarPlayback,
  connectReply,
  prepareReplyPlayer,
  interruptVideoReply,
} from '../../utils/avatarPlayback';

test('a short agent reply reaches live video without a render tick, including after changing players', () => {
  const owner = {};
  const element = () => Object.assign(new EventTarget(), {paused: true, muted: false}) as HTMLAudioElement;
  const one = element(), two = element();
  const tapped: HTMLAudioElement[] = [];
  const route = new AvatarPlayback({ playerOwner: owner }, () => {}, undefined, player => tapped.push(player));
  prepareReplyPlayer(owner, one);
  one.dispatchEvent(new Event('playing'));
  assert.deepEqual(tapped, [one]);
  prepareReplyPlayer(owner, two);
  one.dispatchEvent(new Event('playing'));
  two.dispatchEvent(new Event('playing'));
  route.close();
  two.dispatchEvent(new Event('playing'));
  assert.equal(tapped.length, 2);
  assert.equal(tapped[1], two);
  assert.ok(!one.muted && !two.muted);
});

test('the entire portrait fits without changing camera distance', () => {
  for (const [w, h] of [
    [1100, 700],
    [720, 1280],
    [570, 850],
    [600, 600],
    [460, 1120],
  ]) {
    const frame = frameGeometry(w, h);
    assert.ok(frame.width >= w && frame.height >= h);
    assert.ok(['1x1', '2x3', '9x16'].includes(frame.aspect));
    const [cols, rows] = frame.aspect.split('x').map(Number);
    assert.equal(frame.width / frame.height, cols / rows);
  }
});
test('audio packets include lead-in, finish once after speech, and remain interruptible until remote playback ends', () => {
  const packets: any[] = [];
  const activity: boolean[] = [];
  const turn = new VideoTurn(
    (packet) => packets.push(packet),
    (x) => activity.push(x),
  );
  const packet = (peak = 0) => turn.read(new ArrayBuffer(2560), peak, false);
  for (let n = 0; n < 8; n++) packet();
  assert.equal(packets.length, 0);
  packet(0.2);
  packet(0.3);
  for (let n = 0; n < 9; n++) packet();
  assert.equal(packets[0].sampleRate, 16000);
  assert.equal(Buffer.from(packets[0].audio, 'base64').length, 2560);
  assert.deepEqual(
    packets.map((p) => p.command),
    [...Array(6).fill('audio'), 'audio_end'],
  );
  assert.deepEqual(activity, [true]);
  assert.ok(turn.stalled(performance.now() + 13000));
  turn.interrupt();
  assert.equal(packets.at(-1).command, 'interrupt');
  assert.ok(!turn.stalled(performance.now() + 13000));
  packet(0.2);
  for (let n = 0; n < 6; n++) packet();
  turn.finished();
  turn.interrupt();
  assert.equal(packets.at(-1).command, 'audio_end');
});
test('a failed video route restores the original source and only mutes the selected call', () => {
  const sources = new Set<AudioBufferSourceNode>();
  const connections: AudioNode[] = [];
  const node = {
    connect: (target: AudioNode) => connections.push(target),
  } as unknown as AudioBufferSourceNode;
  const target = {} as AudioNode;
  const playerOwner = {};
  const player = { muted: false, paused: true } as HTMLAudioElement;
  const other = { muted: false, paused: true } as HTMLAudioElement;
  const tapped: AudioBufferSourceNode[] = [];
  const route = new AvatarPlayback({ sources, playerOwner }, (source) => tapped.push(source));
  prepareReplyPlayer(playerOwner, player);
  prepareReplyPlayer({}, other);
  assert.ok(player.muted && !other.muted);
  connectReply(sources, node, target);
  sources.add(node);
  assert.equal(connections.length, 0);
  assert.deepEqual(tapped, [node]);
  route.close();
  route.close();
  assert.ok(!player.muted);
  assert.deepEqual(connections, [target]);
});
test('a remote voice keeps its original volume when video closes', () => {
  const player = { volume: 0.77, srcObject: {}, muted: false } as HTMLAudioElement;
  let interrupted = 0;
  const route = new AvatarPlayback(
    { player },
    () => {},
    () => {
      interrupted++;
    },
  );
  interruptVideoReply(player);
  assert.equal(interrupted, 1);
  assert.equal(player.volume, 0);
  assert.ok(route.owns(player));
  player.muted = true;
  assert.ok(!route.owns(player));
  route.close();
  interruptVideoReply(player);
  assert.equal(interrupted, 1);
  assert.equal(player.volume, 0.77);
  assert.ok(player.muted);
});

test('a single playing clip keeps its pauses and needs just one completion', () => {
  const commands: string[] = [];
  const activity: boolean[] = [];
  const turn = new VideoTurn(packet => commands.push((packet as {command:string}).command), state => activity.push(state));
  const tick = (peak: number, active: boolean) => turn.read(new ArrayBuffer(2560), peak, active);
  for (let phrase = 0; phrase < 7; phrase++) {
    tick(.3, true);
    for (let i = 0; i < 12; i++) tick(0, true);
  }
  assert.deepEqual(commands, Array(91).fill('audio'));
  for (let i = 0; i < 12; i++) tick(0, false);
  assert.deepEqual(commands.filter(c => c === 'audio_end'), ['audio_end']);
  turn.finished();
  assert.deepEqual(activity, [true, false]);
  assert.equal(turn.stalled(performance.now() + 15000), false);
});

test('continuous hosted audio spans a short hesitation and still finishes in silence', () => {
  const commands: string[] = [];
  const turn = new VideoTurn(packet => commands.push((packet as {command:string}).command), () => {});
  const tick = (peak = 0) => turn.read(new ArrayBuffer(2560), peak);
  tick(.1);
  for (let i = 0; i < 7; i++) tick();
  tick(.1);
  assert.ok(!commands.includes('audio_end'));
  for (let i = 0; i < 10; i++) tick();
  assert.equal(commands.at(-1), 'audio_end');
});

test('reply worklet releases 40 ms PCM, clears partial samples and marks interrupted packets', () => {
  const packets: { bytes: ArrayBuffer; peak: number; generation: number }[] = [];
  let processor: any;
  runInNewContext(readFileSync(new URL('../../../public/call-avatar/replies.js',import.meta.url),'utf8'), {
    sampleRate: 48000,
    AudioWorkletProcessor: class {port = {postMessage: (data:any) => packets.push(structuredClone(data))}},
    registerProcessor(_name:string, Processor:any) { processor = new Processor(); },
  });
  const feed = (samples:number, value:number) => processor.process([[new Float32Array(samples).fill(value)]]);
  feed(1919,.5);
  assert.equal(packets.length,0);
  feed(1,.5);
  assert.equal(packets[0].bytes.byteLength,1280);
  feed(960,1);
  processor.port.onmessage();
  feed(960,.25);
  assert.equal(packets.length,1);
  feed(960,.25);
  assert.deepEqual(packets.map(x=>[x.generation,x.peak]),[[0,.5],[1,.25]]);
});

test('a hosted end trims only silence and lets a late final syllable renew the quiet period', () => {
  const packets: string[] = [], states: boolean[] = [];
  const turn = new VideoTurn((p:any) => packets.push(p.command), state => states.push(state), 24000);
  const send = (peak: number, finished = false) => turn.read(new ArrayBuffer(960), peak, finished ? false : undefined);
  send(.20);
  for (let i=0; i<25; i++) send(0); // long pause while the host is still speaking
  send(.01);
  for (let i=0; i<14; i++) send(0,true);
  send(.004,true); // last consonant arrived after listening began
  for (let i=0; i<15; i++) send(0,true);
  assert.ok(packets.every(command => command === 'audio'));
  send(0,true);
  assert.equal(packets.at(-1), 'audio_end');
  assert.deepEqual(states, [true]);
  turn.finished();
  assert.deepEqual(states, [true,false]);
});

test('shorter packets retain silence thresholds and late confirmations cannot reset a new listening face', () => {
  for (const active of [false,undefined]) {
    const signals: boolean[] = [];
    const commands:string[] = [];
    const turn = new VideoTurn(p=>commands.push((p as {command:string}).command),v=>signals.push(v));
    const tick = (peak = 0) => turn.read(new ArrayBuffer(1280),peak,active);
    tick(.2);
    for (let i=1; i<(active===false?8:20); i++) tick();
    assert.equal(commands.at(-1),'audio');
    tick();
    assert.equal(commands.at(-1),'audio_end');
    turn.interrupt();
    turn.finished();
    assert.deepEqual(signals,[true,false]);
  }
});

test('a new quiet answer keeps its low onset and cannot replay audio from before interruption', () => {
  const samples: number[] = [];
  const turn = new VideoTurn((p: any) => {
    if (p.command === 'audio') samples.push(Buffer.from(p.audio,'base64')[0]);
  }, () => {});
  const tick = (marker: number, peak = .002) => turn.read(new Uint8Array(1280).fill(marker).buffer,peak);
  tick(1,.3);
  turn.interrupt();
  tick(2);
  turn.interrupt();
  for (let n=3;n<7;n++) tick(n);
  tick(7,.004);
  assert.deepEqual(samples,[1,4,5,6,7]);
});

test('clearing an idle route does not fake a completed reply',()=>{
  const states:boolean[]=[];
  const turn=new VideoTurn(()=>{},active=>states.push(active));
  turn.interrupt();
  assert.deepEqual(states,[]);
  turn.read(new ArrayBuffer(1280),.08);
  turn.interrupt();
  turn.interrupt();
  assert.deepEqual(states,[true,false]);
});

test('late remote interruption cannot finish the new turn, including a quiet restart', () => {
  const states:boolean[] = [], packets:any[] = [];
  const turn = new VideoTurn(p => packets.push(p), v => states.push(v), 24000);
  const tick = (peak=0) => turn.read(new ArrayBuffer(960),peak);
  tick(.5);
  turn.interrupt();
  for(let n=0;n<10;n++) tick(.001);
  tick(.02);
  assert.equal(packets.filter(p=>p.sampleRate === 24000).length,8);
  turn.finished(true);
  assert.deepEqual(states,[true,false,true]);
  for(let n=0;n<39;n++) tick();
  assert.equal(packets.at(-1).command,'audio');
  tick();
  assert.equal(packets.at(-1).command,'audio_end');
  turn.finished(false);
  assert.deepEqual(states,[true,false,true,false]);
});

test('20 ms high quality PCM stays on time across device clocks and interrupts', () => {
  for (const sampleRate of [16000, 44100, 48000, 96000]) {
    const packets:any[] = [];
    let processor:any;
    runInNewContext(readFileSync(new URL('../../../public/call-avatar/replies.js',import.meta.url),'utf8'), {
      sampleRate,
      AudioWorkletProcessor: class { port = {postMessage: (v:any) => packets.push(structuredClone(v))} },
      registerProcessor(_name:string, Processor:any) { processor = new Processor(); },
    });
    processor.port.onmessage({data:{sampleRate:24000}});
    const feed=(size:number,x:number)=>processor.process([[new Float32Array(size).fill(x)]]);
    feed(sampleRate/50 - 1,.25);
    assert.equal(packets.length,0);
    feed(1,.25);
    feed(43,1);
    processor.port.onmessage({data:'clear'});
    for (let i=0;i<sampleRate;i+=128) feed(Math.min(128,sampleRate-i),-.5);
    assert.equal(packets.length,51);
    assert.equal(packets[0].generation,0);
    assert.ok(packets.slice(1).every(p=>p.generation===1 && p.bytes.byteLength===960 &&
      p.peak===.5 && new DataView(p.bytes).getInt16(0,true)===-16383));
  }
});

test('body movement waits for continued speech after a real phrase break',()=>{
  let shifts=0;
  const turn=new VideoTurn(()=>{},()=>{},24000,()=>{shifts++});
  function packet(ms:number,peak:number){
    for(let t=0;t<ms;t+=20) turn.read(new ArrayBuffer(960),peak,true);
  }
  packet(400,.1);
  packet(240,0);
  packet(3300,.1);
  packet(100,0);
  packet(360,.1);
  assert.equal(shifts,0);
  packet(240,0);
  assert.equal(shifts,0,'no movement during silence');
  packet(20,.1);
  assert.equal(shifts,0,'a noise spike is not a new phrase');
  packet(240,0);
  packet(160,.1);
  assert.equal(shifts,1);
  packet(240,0);
  turn.interrupt();
  packet(500,.1);
  assert.equal(shifts,1);
});

test('a short digital pause adds at most one silent packet before a quiet onset',()=>{
  const sizes:number[]=[];
  const turn=new VideoTurn(()=>sizes.push(1),()=>{},24000);
  for(let n=0;n<5;n++)turn.read(new ArrayBuffer(960),0);
  turn.read(new ArrayBuffer(960),.002);
  turn.read(new ArrayBuffer(960),.008);
  assert.equal(sizes.length,3);
});
test('only one packet of digital silence precedes a new quiet reply',()=>{
  const events:any[]=[];
  const turn=new VideoTurn(p=>events.push(p),()=>{},24000);
  const packet=(peak:number)=>turn.read(new ArrayBuffer(960),peak);
  packet(.001);
  for(let n=0;n<30;n++)packet(0);
  packet(.002);
  packet(.004);
  assert.equal(events.length,3);
});

test('a two-clause reply cues posture while the second clause is still being spoken',()=>{
  for (const rate of [16000,24000] as const) {
    let shifts=0;
    const turn=new VideoTurn(()=>{},()=>{},rate,()=>{ shifts++; });
    const chunk=rate===24000?20:40;
    const send=(ms:number,peak:number)=>{
      for(let t=0;t<ms;t+=chunk) turn.read(new ArrayBuffer(rate*chunk/500),peak);
    };
    send(1280,.1);
    send(120,0);
    send(200,.1);
    assert.equal(shifts,0,'a brief hesitation is not a new thought');
    send(200,0);
    assert.equal(shifts,0,'no gesture during a pause');
    send(120,.1);
    assert.equal(shifts,1);
  }
});

test('sub-audible decoder noise does not queue a 120 ms lead before every reply',()=>{
  const packets:number[]=[];
  const turn=new VideoTurn((p:any)=>packets.push(Buffer.from(p.audio,'base64')[0]),()=>{},24000);
  const send=(value:number)=>turn.read(new Uint8Array(960).fill(value).buffer,value/32767);
  for(let n=0;n<15;n++)send(1);
  send(31);
  send(40);
  send(133);
  assert.deepEqual(packets,[1,31,40,133],'retain a safety packet and the quiet opening consonant');
});

test('a stressed syllable after a soft passage can cue a shoulder shift without a silent pause', () => {
  for (const rate of [16000, 24000] as const) {
    let beats=0;
    const turn=new VideoTurn(()=>{},()=>{},rate,()=>beats++);
    const feed=(n:number,peak:number)=>{
      for (let i=0;i<n;i++) turn.read(new ArrayBuffer(rate/25),peak,true);
    };
    feed(85,.08);
    feed(9,.012);
    feed(1,.14);
    feed(9,.012);
    assert.equal(beats,0,'ignore a transient');
    feed(4,.11);
    assert.equal(beats,1);
    feed(30,.11);
    assert.equal(beats,1,'a sustained note is not a second accent');
    turn.interrupt();
    feed(10,.012);
    feed(4,.13);
    assert.equal(beats,1,'do not carry energy over an interruption');
  }
});

test('an old normal completion after interrupt cannot retire a replacement still streaming',()=>{
  const states:boolean[]=[];
  const turn=new VideoTurn(()=>{},v=>states.push(v),24000);
  const start=()=>turn.read(new ArrayBuffer(960),.08,false);
  const end=()=>{for(let i=0;i<16;i++)turn.read(new ArrayBuffer(960),0,false);};
  start(); end(); turn.interrupt();
  start(); turn.finished(false);
  assert.equal(turn.playbackPending,true);
  assert.deepEqual(states,[true,false,true]);
  end(); start(); turn.finished();
  assert.equal(turn.playbackPending,true,'the previous completed segment must be retired first');
  end(); turn.finished();
  assert.deepEqual(states,[true,false,true,true,false],'each segment starts, only the final one stops playback');
});

test('a confirmed rising soft onset starts the paired relay early, preserving the exact packet order',()=>{
  const packets:number[]=[];
  const turn=new VideoTurn((p:any)=>packets.push(Buffer.from(p.audio,'base64')[0]),()=>{},24000);
  const send=(value:number, speaking=true)=>turn.read(new Uint8Array(960).fill(value).buffer,value/32767,undefined,speaking);
  send(0,false);
  send(40);
  assert.equal(packets.length,0);
  send(71);
  assert.deepEqual(packets,[0,40,71]);
  for (const n of [64,65,79,88,120]) send(n);
  assert.deepEqual(packets,[0,40,71,64,65,79,88,120]);
});

test('steady noise, unconfirmed rises, and packets from a canceled turn cannot start the shortcut',()=>{
  let starts=0;
  const turn=new VideoTurn(()=>{},active=>{if(active)starts++},24000);
  const read=(value:number,speaking=true)=>turn.read(new ArrayBuffer(960),value/32767,undefined,speaking);
  for(let n=0;n<20;n++)read(45);
  turn.interrupt();
  read(40,false);read(80,false);
  read(40);
  turn.interrupt();
  read(80);
  read(4);
  assert.equal(starts,0);
  read(170,false);
  assert.equal(starts,1);
});

test('steady decoder hiss during idle leaves a single guard packet, without losing a soft word',()=>{
  const sent:number[]=[];
  const t=new VideoTurn((m:any)=>sent.push(Buffer.from(m.audio,'base64')[0]),()=>{},24000);
  const push=(n:number,peak:number,voiced=false)=>t.read(new Uint8Array(960).fill(n).buffer,peak/32767,undefined,voiced);
  for(let i=0;i<40;i++)push(i,9+i%2);
  assert.equal(sent.length,0);
  push(40,18,true);push(41,30,true);push(42,127,true);
  assert.deepEqual(sent,[39,40,41,42]);
});

test('low consonants during speech and short quiet onsets retain the entire lead',()=>{
  const sent:number[]=[];
  const t=new VideoTurn((m:any)=>{if(m.audio)sent.push(Buffer.from(m.audio,'base64')[0])},()=>{},24000);
  const push=(n:number,speaking=false)=>t.read(new Uint8Array(960).fill(n).buffer,n===90?.1:10/32767,undefined,speaking);
  for(let i=0;i<16;i++)push(i,true);
  push(90,true);
  assert.deepEqual(sent,[10,11,12,13,14,15,90]);
  t.interrupt();
  sent.length=0;
  for(let i=0;i<6;i++)push(i);
  push(90);
  assert.deepEqual(sent,[0,1,2,3,4,5,90]);
});

test('a continuous answer has one posture opportunity measured in voiced PCM, independent of sample rate',()=>{
  for (const rate of [16000,24000] as const) {
    let moves=0;
    const turn=new VideoTurn(()=>{},()=>{},rate,undefined,()=>moves++);
    const feed=(count:number,level:number)=>{for(let i=0;i<count;i++) turn.read(new ArrayBuffer(rate/25),level,true);};
    feed(100,.1);
    feed(150,0);
    assert.equal(moves,0);
    turn.interrupt();
    feed(35,.1);
    assert.equal(moves,0);
    feed(90,.1);
    assert.equal(moves,1);
    feed(300,.1);
    assert.equal(moves,1);
    feed(50,0);
    feed(125,.1);
    assert.equal(moves,2);
  }
});

test('a missing end signal can only retire a drained reply, once, without interrupting or replaying it', () => {
  const states: boolean[] = [], commands: string[] = [];
  const turn = new VideoTurn(packet => commands.push((packet as { command: string }).command), state => states.push(state));
  const start = () => turn.read(new ArrayBuffer(640), .08);
  const end = () => turn.read(new ArrayBuffer(10240), 0, false);
  start(); end(); start(); end();
  turn.finished();
  const now = performance.now();
  assert.equal(turn.checkPlayback(now + 5000, () => assert.fail('no early sampling')), false);
  assert.equal(turn.checkPlayback(now + 11000, () => 'drained'), false);
  assert.equal(turn.playbackPending, true);
  assert.equal(turn.checkPlayback(now + 12200, () => 'drained'), false);
  assert.equal(turn.playbackPending, false);
  turn.finished();
  assert.deepEqual(states, [true, true, false]);
  assert.deepEqual(commands, ['audio','audio_end','audio','audio_end']);
  start();
  turn.finished();
  assert.equal(turn.checkPlayback(now + 20000, () => assert.fail('still sending')), false);
  assert.equal(turn.playbackPending, true);
  end(); turn.finished();
  assert.deepEqual(states, [true, true, false, true, false]);
});

test('a stalled reply without evidence times out and a slow audible return gets bounded grace', () => {
  const turn = new VideoTurn(() => {}, () => {});
  turn.read(new ArrayBuffer(640), .08);
  turn.read(new ArrayBuffer(10240), 0, false);
  const now = performance.now();
  assert.equal(turn.checkPlayback(now + 12200, () => undefined), true);
  assert.equal(turn.checkPlayback(now + 12200, () => 'pending'), false);
  assert.equal(turn.checkPlayback(now + 17200, () => 'pending'), true);
  assert.equal(turn.playbackPending, true);
  turn.interrupt();
  assert.equal(turn.checkPlayback(now + 18000, () => assert.fail('cancelled')), false);
});
