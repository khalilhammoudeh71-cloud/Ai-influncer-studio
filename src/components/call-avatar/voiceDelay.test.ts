import test from 'node:test';
import assert from 'node:assert/strict';
import { avatarSpeaker, voiceDelay } from './voiceDelay';

test('only intentional, bounded delay settings affect playback', () => {
  for (const value of [NaN, Infinity, -100, 0, 30000]) assert.equal(voiceDelay(value), 0);
  assert.equal(voiceDelay(120), 120);
});

function setup(mode: 'call' | 'preview' = 'call') {
  const video = { muted: false };
  const links = new Set<object>();
  const nodes: Array<{delayTime: {value: number}}> = [];
  function audioNode() {
    return {
      connect(next: object) { links.add(this); return next; },
      disconnect() { links.delete(this); },
    };
  }
  const changes: [number, number][] = [];
  const gates: object[] = [];
  const ctx = Object.assign(new EventTarget(), {
    currentTime: 0,
    createGain: () => {
      const node = { ...audioNode(), gain: {
        cancelScheduledValues(now: number) {
          while (changes.length && changes.at(-1)![1] >= now) changes.pop();
        },
        setValueAtTime(level:number, time:number) { changes.push([level,time]); },
      }};
      gates.push(node);
      return node;
    },
    state: 'running', destination: {},
    createMediaStreamSource: () => audioNode(),
    createDelay: () => {
      const delay = { ...audioNode(), delayTime: { value: 0, setValueAtTime(v:number) { this.value = v; } } };
      nodes.push(delay);
      return delay;
    },
  });
  const speaker = avatarSpeaker(video as HTMLVideoElement, {} as MediaStream, ctx as unknown as AudioContext, mode);
  return { ctx, speaker, video, links, nodes, gates, changes };
}

test('a preview keeps one measured path through zero, live adjustments and device suspension', () => {
  const { speaker, ctx, video, links, nodes, gates } = setup('preview');
  for (const ms of [0, 5, 10, 15, 20, 60, 440, 800, 1500, 60, 0]) {
    speaker.set(ms);
    assert.equal(video.muted, true);
    assert.equal(speaker.path()?.output, gates[0]);
    assert.equal(nodes[0].delayTime.value, ms / 1000);
    assert.equal(links.size, 3);
    ctx.state = 'suspended';
    ctx.dispatchEvent(new Event('statechange'));
    assert.equal(video.muted, true);
    ctx.state = 'running';
    ctx.dispatchEvent(new Event('statechange'));
  }
  assert.equal(nodes.length, 1);
  speaker.close();
  assert.equal(links.size, 0);
  assert.equal(video.muted, false);
});

test('a failed preview route cannot play undelayed audio while claiming a delay', () => {
  const { speaker, ctx, links } = setup('preview');
  ctx.createDelay = () => { throw Error('device unavailable'); };
  assert.throws(() => speaker.set(440));
  assert.equal(speaker.path(), undefined);
  assert.equal(links.size, 0);
  speaker.close();
});

test('delay affects only the returned audio, leaving exactly one audible path', () => {
  const { speaker, video, links, nodes } = setup();
  speaker.set(0);
  assert.equal(links.size, 3);
  assert.equal(video.muted, true);
  assert.equal(nodes[0].delayTime.value, 0);
  speaker.set(120);
  assert.equal(video.muted, true);
  assert.equal(nodes[0].delayTime.value, 0.12);
  speaker.set(200);
  assert.equal(nodes[0].delayTime.value, 0.2);
  assert.equal(links.size, 3);
  speaker.set(0);
  assert.equal(links.size, 3);
  assert.equal(video.muted, true);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].delayTime.value, 0);
  speaker.close();
  assert.equal(video.muted, false);
  assert.equal(links.size, 0);
});

test('interruption drops buffered speech and teardown cannot reactivate the speaker', () => {
  const { speaker, ctx, links, video, nodes } = setup();
  speaker.set(120);
  speaker.interrupt();
  assert.equal(links.has(nodes[0]), false);
  assert.equal(links.size,0);
  assert.equal(video.muted,true);
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(links.size,0);
  speaker.resume();
  assert.equal(nodes[1].delayTime.value, 0.12);
  speaker.close();
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(video.muted, false);
  assert.equal(links.size, 0);
});

test('the native player only has a sound track during fallback', () => {
  const { ctx } = setup();
  const track = {};
  const tracks = new Set<object>();
  const camera = { muted: false, srcObject: {
    getAudioTracks: () => [...tracks],
    addTrack: (t: object) => tracks.add(t),
    removeTrack: (t: object) => tracks.delete(t),
  } };
  const speaker = avatarSpeaker(camera as unknown as HTMLVideoElement,
    { getAudioTracks: () => [track] } as unknown as MediaStream, ctx as unknown as AudioContext);
  speaker.set(500);
  assert.equal(tracks.size, 0);
  ctx.state = 'suspended';
  ctx.dispatchEvent(new Event('statechange'));
  assert.ok(tracks.has(track));
  ctx.state = 'running';
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(tracks.size, 0);
  assert.equal(speaker.applied(), 500);
  speaker.close();
});

test('suspension and routing failure restore direct video sound', () => {
  const { speaker, ctx, video, links } = setup();
  speaker.set(120);
  ctx.state = 'suspended';
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(video.muted, false);
  assert.equal(links.size, 0);
  ctx.createDelay = () => { throw Error('device unavailable'); };
  ctx.state = 'running';
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(video.muted, false);
  assert.equal(speaker.applied(), 0);
  speaker.close();
});

for (const mode of ['preview', 'call'] as const) {
  test(mode + ' keeps the returned tracks together until explicitly adjusted, even after a pause', () => {
    const { ctx, links, nodes } = setup();
    const track = {};
    const tracks = new Set([track]);
    const camera = { muted: false, srcObject: {
      getAudioTracks: () => [...tracks],
      addTrack: (t: object) => tracks.add(t),
      removeTrack: (t: object) => tracks.delete(t),
    } };
    const speaker = avatarSpeaker(camera as unknown as HTMLVideoElement,
      { getAudioTracks: () => [track] } as unknown as MediaStream, ctx as unknown as AudioContext, mode);
    speaker.original();
    for (const state of ['suspended', 'running']) {
      ctx.state = state;
      ctx.dispatchEvent(new Event('statechange'));
      speaker.interrupt();
      assert.equal(camera.muted,true);
      ctx.dispatchEvent(new Event('statechange'));
      assert.equal(camera.muted,true);
      assert.ok(tracks.has(track));
      speaker.resume();
      assert.equal(camera.muted, false);
      assert.equal(nodes.length, 0);
      assert.ok(tracks.has(track));
    }
    speaker.set(40);
    assert.equal(camera.muted, true);
    assert.ok(tracks.has(track), "the SDK stream stays intact while the player is muted");
    assert.equal(speaker.applied(), 40);
    speaker.original();
    assert.equal(camera.muted, false);
    assert.ok(tracks.has(track));
    assert.equal(speaker.path(), undefined);
    assert.equal(links.size, 0);
    speaker.close();
  });
}

test('raising delay never replays speech, even with several changes before the gate opens',()=>{
  const {ctx,speaker,changes}=setup();
  speaker.set(65);
  ctx.currentTime=1;
  speaker.set(440);
  assert.deepEqual(changes,[[0,1],[1,1.375]]);
  ctx.currentTime=1.1;
  speaker.set(565);
  assert.deepEqual(changes.slice(-2),[[0,1.1],[1,1.5]]);
  ctx.currentTime=1.25;
  speaker.set(60);
  assert.deepEqual(changes.at(-1),[1,1.25]);
  assert.equal(speaker.applied(),60);
  speaker.close();
});

test('sync checks requested during an interruption wait for the rebuilt speaker and keep the delay',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {speaker}=setup();
  speaker.set(65);
  const original=speaker.path()?.output;
  speaker.interrupt();
  const controller=new AbortController();
  let ready=false;
  const pending=speaker.whenReady(controller.signal).then(ok=>{ready=true;return ok;});
  t.mock.timers.tick(550);
  await Promise.resolve();
  assert.equal(ready,false);
  speaker.resume();
  assert.equal(await pending,true);
  assert.notEqual(speaker.path()?.output,original);
  assert.equal(speaker.applied(),65);
  speaker.interrupt();
  const stopped=speaker.whenReady(controller.signal);
  controller.abort();
  assert.equal(await stopped,false);
  const expires=speaker.whenReady(new AbortController().signal);
  t.mock.timers.tick(5500);
  assert.equal(await expires,false);
  const ended=speaker.whenReady(new AbortController().signal);
  speaker.close();
  assert.equal(await ended,false);
});
