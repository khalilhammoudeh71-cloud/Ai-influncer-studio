import test from 'node:test';
import assert from 'node:assert/strict';
import { QwenNativeCall } from './qwenNativeCall';

test('WebRTC configures the custom voice before attaching the microphone and cleans up on hangup', async (t) => {
  const statuses: string[] = [], messages: string[] = [], events: any[] = [], errors: string[] = [];
  let attached = false, micStopped = false, channelClosed = false, peerClosed = false;
  const mic = { stop() { micStopped = true; } };
  class Channel {
    onmessage?: (event: { data: string }) => void;
    readyState = 'open';
    emit(event: object) { this.onmessage?.({ data: JSON.stringify(event) }); }
    send(data: string) { events.push(JSON.parse(data)); }
    close() { channelClosed = true; }
  }
  const channel = new Channel();
  class Peer {
    localDescription = { sdp: 'local-offer' };
    iceGatheringState = 'complete';
    addTransceiver() { return { sender: { async replaceTrack(track: object) { assert.equal(track, mic); attached = true; } } }; }
    createDataChannel() { return channel; }
    async createOffer() { return this.localDescription; }
    async setLocalDescription() {}
    async setRemoteDescription(answer: { sdp: string }) { assert.equal(answer.sdp, 'provider-answer'); }
    addEventListener() {}
    removeEventListener() {}
    getReceivers() { return []; }
    close() { peerClosed = true; }
  }
  class Audio { static current: Audio; constructor() { Audio.current = this; } volume = 1; muted = true; async play() {} pause() {} }
  for (const [name, value] of Object.entries({
    RTCPeerConnection: Peer, Audio,
    navigator: { mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [mic], getTracks: () => [mic] }) } },
  })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else Reflect.deleteProperty(globalThis, name); });
  }
  const turn = () => new Promise(resolve => setImmediate(resolve));
  const call = new QwenNativeCall({ state: s => statuses.push(s), error: e => errors.push(e), metric() {},
    message: m => messages.push(m.content), tool: async () => ({}) });
  await call.start(async (_signal, sdp) => {
    assert.equal(sdp, 'local-offer');
    return { sdp: 'provider-answer', voice: 'custom-rawan', instructions: 'Speak as Rawan.' };
  });
  channel.emit({ type: 'session.created' });
  await turn();
  assert.equal(events[0].session.voice, 'custom-rawan');
  assert.equal(events[0].session.instructions, 'Speak as Rawan.');
  assert.equal(attached, false);
  channel.emit({ type: 'session.updated', session: { voice: 'custom-rawan' } });
  await turn();
  assert.ok(attached);
  assert.equal(statuses.at(-1), 'listening');
  channel.emit({ type: 'response.created', response: { id: 'r1' } });
  channel.emit({ type: 'response.audio_transcript.delta', item_id: 'i1', response_id: 'r1', delta: 'Hello' });
  await turn();
  call['duck'](true);
  assert.equal(Audio.current.volume, 0.18);
  call['duck'](false);
  assert.equal(Audio.current.volume, 1);
  assert.equal(events.length, 1);
  call.mute(true);
  assert.equal(Audio.current.muted, false);
  call.takeTurn();
  assert.equal(Audio.current.muted, true);
  call.mute(true);
  channel.emit({ type: 'response.created', response: { id: 'r1' } });
  assert.equal(Audio.current.muted, true);
  assert.equal(events.at(-1).type, 'response.cancel');
  channel.emit({ type: 'response.audio_transcript.done', item_id: 'i1', response_id: 'r1', transcript: 'Late final' });
  await turn();
  assert.deepEqual(messages, ['Hello\n[Voice reply interrupted; some text may not have played.]']);
  call.end();
  assert.ok(micStopped && channelClosed && peerClosed);
  assert.deepEqual(errors, []);
});
