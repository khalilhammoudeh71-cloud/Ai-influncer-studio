import test from 'node:test';
import assert from 'node:assert/strict';
import { avatarSpeaker, voiceDelay } from './voiceDelay';

test('only intentional, bounded delay settings affect playback', () => {
  for (const value of [NaN, Infinity, -100, 0, 30000]) assert.equal(voiceDelay(value), 0);
  assert.equal(voiceDelay(120), 120);
});

function setup() {
  const video = { muted: false };
  const links = new Set<object>();
  const nodes: Array<{delayTime: {value: number}}> = [];
  function audioNode() {
    return {
      connect(next: object) { links.add(this); return next; },
      disconnect() { links.delete(this); },
    };
  }
  const ctx = Object.assign(new EventTarget(), {
    state: 'running', destination: {},
    createMediaStreamSource: () => audioNode(),
    createDelay: () => {
      const delay = { ...audioNode(), delayTime: { value: 0 } };
      nodes.push(delay);
      return delay;
    },
  });
  const speaker = avatarSpeaker(video as HTMLVideoElement, {} as MediaStream, ctx as unknown as AudioContext);
  return { ctx, speaker, video, links, nodes };
}

test('delay affects only the returned audio, leaving exactly one audible path', () => {
  const { speaker, video, links, nodes } = setup();
  speaker.set(0);
  assert.equal(links.size, 0);
  assert.equal(video.muted, false);
  speaker.set(120);
  assert.equal(video.muted, true);
  assert.equal(nodes[0].delayTime.value, 0.12);
  speaker.set(200);
  assert.equal(nodes[0].delayTime.value, 0.2);
  assert.equal(links.size, 2);
  speaker.set(0);
  assert.equal(video.muted, false);
  assert.equal(links.size, 0);
  speaker.close();
});

test('interruption drops buffered speech and teardown cannot reactivate the speaker', () => {
  const { speaker, ctx, links, video, nodes } = setup();
  speaker.set(120);
  speaker.flush();
  assert.equal(links.has(nodes[0]), false);
  assert.equal(nodes[1].delayTime.value, 0.12);
  speaker.close();
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(video.muted, false);
  assert.equal(links.size, 0);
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
