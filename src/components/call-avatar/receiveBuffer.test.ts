import test from 'node:test';
import assert from 'node:assert/strict';
import { receiveBuffer } from './receiveBuffer';

function receiver(kind: 'audio' | 'video', ms: number) {
  const packet = { kind, type: 'inbound-rtp', ssrc: 1, jitterBufferDelay: 0, jitterBufferEmittedCount: 0,
    packetsLost: 0, jitter: .009, concealedSamples: 0, framesDropped: 0 };
  return {
    packet, jitterBufferTarget: null as number | null,
    async getStats() {
      packet.jitterBufferDelay += ms / 1000 * 100;
      packet.jitterBufferEmittedCount += 100;
      return new Map([['rx', { ...packet }]]) as unknown as RTCStatsReport;
    },
  };
}

test('measure queue changes for both tracks and only request less buffering together, between replies', async () => {
  const a = receiver('audio', 95), v = receiver('video', 110);
  let idle = false;
  const pair = receiveBuffer(a, v, true, () => idle);
  await pair.sample();
  assert.equal(pair.stats(), undefined);
  await pair.sample();
  await pair.sample();
  assert.deepEqual(pair.stats(), { audioMs: 95, videoMs: 110 });
  assert.equal(a.jitterBufferTarget, null);
  idle = true;
  await pair.sample();
  assert.equal(a.jitterBufferTarget, 20);
  assert.equal(v.jitterBufferTarget, 20);
  a.packet.concealedSamples++;
  await pair.sample();
  assert.equal(a.jitterBufferTarget, null);
  assert.equal(v.jitterBufferTarget, null);
  for (let i = 0; i < 4; i++) await pair.sample();
  assert.equal(v.jitterBufferTarget, null);
});

test('leave short, constrained, unsupported, previously configured and unstable queues alone', async () => {
  for (const mode of ['short', 'slow', 'missing', 'configured', 'loss', 'jitter', 'frozen', 'throws']) {
    const a = receiver('audio', mode === 'short' ? 30 : 100), v = receiver('video', 120);
    if (mode === 'configured') v.jitterBufferTarget = 170;
    if (mode === 'missing') Reflect.deleteProperty(v, 'jitterBufferTarget');
    if (mode === 'throws') Object.defineProperty(v, 'jitterBufferTarget', { get: () => null, set() { throw Error(); } });
    const pair = receiveBuffer(a, v, mode !== 'slow', () => true);
    for (let i = 0; i < 5; i++) {
      if (mode === 'jitter') a.packet.jitter = .07;
      if (mode === 'loss') v.packet.packetsLost++;
      if (mode === 'frozen') v.packet.jitterBufferEmittedCount -= 100;
      await pair.sample();
    }
    assert.equal(a.jitterBufferTarget, null, mode);
    assert.equal(v.jitterBufferTarget, mode === 'configured' ? 170 : mode === 'missing' ? undefined : null, mode);
  }
});

test('closing or a playback stall restores defaults and prevents late stats from changing anything', async () => {
  for (const action of ['close', 'stall'] as const) {
    const a = receiver('audio', 120), v = receiver('video', 120);
    const pair = receiveBuffer(a, v, true, () => true);
    await pair.sample();
    await pair.sample();
    assert.equal(a.jitterBufferTarget, null);
    await pair.sample();
    assert.equal(a.jitterBufferTarget, 20);
    const pending = pair.sample();
    pair[action]();
    await pending;
    assert.equal(a.jitterBufferTarget, null);
    assert.equal(v.jitterBufferTarget, null);
  }
});
