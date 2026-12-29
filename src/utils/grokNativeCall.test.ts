import { conversationalDelivery, grokDeliveryInstructions } from '../../shared/grokDelivery';
import { normalizeCallPreferences } from '../../shared/voiceCallPreferences';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GrokNativeCall } from './grokNativeCall';
import { GROK_REALTIME_URL } from '../../shared/grokVoice';

test('sets up the selected clone, handles barge-in and releases call audio', async (t) => {
  let constraints: MediaStreamConstraints | undefined;
  const messages: string[] = [];
  const sent: any[] = [], states: string[] = [], errors: string[] = [];
  let trackStopped = false, audioStopped = false, audioClosed = false, socketClosed = false;
  const mic = { enabled: true, stop() { trackStopped = true; } };

  class Socket {
    static OPEN = 1;
    static instance: Socket;
    readyState = Socket.OPEN;
    onopen?: () => void;
    onmessage?: (event: { data: string }) => void;
    constructor(url: string, protocols: string[]) {
      Socket.instance = this;
      assert.equal(url, GROK_REALTIME_URL);
      assert.deepEqual(protocols, ['xai-client-secret.ephemeral-fixture']);
    }
    send(message: string) { sent.push(JSON.parse(message)); }
    close() { socketClosed = true; }
    emit(event: object) { this.onmessage?.({ data: JSON.stringify(event) }); }
  }
  const gains: number[] = [];
  class Context {
    sampleRate = 24000;
    currentTime = 1;
    destination = {};
    audioWorklet = { addModule: async () => {} };
    async resume() {}
    async close() { audioClosed = true; }
    createMediaStreamSource() { return { connect() {} }; }
    createBiquadFilter() {
      const index = gains.length;
      gains.push(0);
      return {frequency:{},connect(target:unknown){return target},gain:{setTargetAtTime(n:number){gains[index]=n}}};
    }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createBuffer() { return { duration: .02, getChannelData: () => new Float32Array(1) }; }
    createBufferSource() { return { connect() {}, start() {}, stop() { audioStopped = true; }, disconnect() {} }; }
  }
  class Worklet { port = {}; connect(node: object) { return node; } disconnect() {} }
  for (const [name, value] of Object.entries({
    WebSocket: Socket, AudioContext: Context, AudioWorkletNode: Worklet,
    navigator: { mediaDevices: { getUserMedia: async (options: MediaStreamConstraints) => { constraints = options; return { getTracks: () => [mic], getAudioTracks: () => [mic] }; } } },
  })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else Reflect.deleteProperty(globalThis, name); });
  }
  const call = new GrokNativeCall({ grokDelivery: conversationalDelivery, grokInput: normalizeCallPreferences({grokMicSensitivity:'high', grokPauseMs:850}), state: value => states.push(value), error: value => errors.push(value), message(m) { if (m.role === "model") messages.push(m.content); }, metric() {}, tool: async () => ({}) });
  call.mute(true);
  await call.start(async () => ({ token: 'ephemeral-fixture', voice: 'rawan123', instructions: 'Use Rawan’s persona.', history: [], tools: [] }));
  const socket = Socket.instance;
  assert.equal(mic.enabled, false);
  call.mute(false);
  assert.equal(mic.enabled, true);
  call.mute(true);
  assert.equal(mic.enabled, false);
  socket.onopen?.();
  assert.equal((constraints?.audio as MediaTrackConstraints).autoGainControl, true);
  assert.deepEqual(sent[0].session.turn_detection, {type:'server_vad', threshold:0.7, silence_duration_ms:850});
  assert.equal(sent[0].session.voice, 'rawan123');
  assert.equal(sent[0].session.instructions, 'Use Rawan’s persona.' + grokDeliveryInstructions(conversationalDelivery));
  assert.equal(sent[0].session.audio.output.speed, 1.1);
  assert.deepEqual(sent[0].session.reasoning, {effort:'high'});
  assert.equal(call.sendText('Too early'), false);
  socket.emit({ type: 'session.updated', session: { voice: 'rawan123' } });
  const updated = normalizeCallPreferences({grokDelivery:{style:"candid",speed:1.25,reasoning:'none'}, grokPauseMs:950});
  const first = call.updateSettings(updated);
  const old = sent.at(-1);
  assert.equal(old.session.audio.output.speed, 1.25);
  assert.equal(old.session.reasoning.effort, 'none');
  assert.equal(old.session.turn_detection.silence_duration_ms, 950);
  assert.equal(old.session.instructions, 'Use Rawan’s persona.' + grokDeliveryInstructions(updated.grokDelivery));
  const reset = call.updateSettings(normalizeCallPreferences());
  const latest = sent.at(-1);
  assert.equal(await first, false);
  assert.equal(latest.session.instructions, 'Use Rawan’s persona.');
  assert.equal(latest.session.audio.output.speed, 1);
  assert.equal(latest.session.voice, undefined);
  socket.emit({type:'error',error:{event_id:old.event_id,code:'invalid_request_error'}});
  socket.emit({type:'session.updated',session:old.session});
  socket.emit({type:'session.updated',session:latest.session});
  assert.equal(await reset, true);
  const rejected = call.updateSettings(updated);
  socket.emit({type:'error',error:{event_id:sent.at(-1).event_id, code:'invalid_request_error'}});
  assert.equal(await rejected, false);
  assert.equal(states.length, 1);
  assert.equal(call.sendText('Hello'), true);
  socket.emit({ type: 'response.created', response: { id: 'reply' } });
  socket.emit({ type: 'response.output_audio.delta', response_id: 'reply', delta: 'AAA=' });
  assert.equal(states.at(-1), 'speaking');
  call.setTone(-10);
  assert.equal(gains[1], -10);
  call.setTone(10);
  assert.deepEqual(gains, [-10, 0]);
  socket.emit({ type: 'response.output_audio_transcript.delta', response_id: 'reply', delta: 'Wait' });
  call.takeTurn();
  assert.equal(mic.enabled, true);
  assert.equal(sent.at(-1).type, 'response.cancel');
  assert.match(messages[0], /Wait.*\n.*interrupted/);
  call.mute(true);
  socket.emit({ type: 'input_audio_buffer.speech_started' });
  assert.equal(audioStopped, true);
  socket.emit({ type: 'response.output_audio.delta', response_id: 'reply', delta: 'AAA=' });
  assert.equal(states.at(-1), 'listening');
  socket.emit({ type: 'response.created', response: { id: 'second' } });
  socket.emit({ type: 'response.output_audio.delta', response_id: 'reply', delta: 'AAA=' });
  assert.equal(states.at(-1), 'thinking');
  socket.emit({ type: 'response.output_audio.delta', response_id: 'second', delta: 'AAA=' });
  assert.equal(states.at(-1), 'speaking');
  const ending = call.updateSettings(updated);
  call.end();
  assert.equal(await ending, false);
  assert.ok(trackStopped && audioClosed && socketClosed);
  assert.deepEqual(errors, []);
});

test('Grok expires stalled microphone startup and stops a late stream without authenticating', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let resolve!: (stream: unknown) => void; const pending = new Promise<unknown>(done => { resolve = done; });
  let stopped = false, authenticated = false;
  const errors: string[] = [];
  for (const [name, value] of Object.entries({
    AudioContext: class { async resume() {} async close() {} },
    navigator: { mediaDevices: { getUserMedia: () => pending } },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
  }
  const call = new GrokNativeCall({ state() {}, error: value => errors.push(value), message() {}, metric() {}, tool: async () => ({}) });
  const startup = call.start(async () => { authenticated = true; throw Error('unexpected'); });
  await Promise.resolve();
  t.mock.timers.tick(15001);
  assert.match(errors[0], /microphone/);
  resolve({ getTracks: () => [{ stop() { stopped = true; } }] });
  await startup;
  assert.ok(stopped && !authenticated);
});

test('invalid Grok listening settings leave provider defaults intact', () => {
  const preferences = normalizeCallPreferences({grokMicSensitivity:'loud', grokPauseMs:0, nearMic:false});
  assert.equal(preferences.grokMicSensitivity, undefined);
  assert.equal(preferences.grokPauseMs, undefined);
  assert.ok(!preferences.nearMic);
});

test('Grok delivery migrates old controls, filters invalid values and leaves presets alone by default', () => {
  const prefs = normalizeCallPreferences({grokDelivery:{emotion:0, speed:2, expression:105, warmth:'bad', reasoning:'none'}});
  assert.deepEqual(prefs.grokDelivery, {style:'calm', reasoning:'none'});
  assert.match(grokDeliveryInstructions(prefs.grokDelivery), /understated/);
  assert.equal(grokDeliveryInstructions(), '');
  assert.match(grokDeliveryInstructions({style:'candid'}), /frank/);
  assert.equal(normalizeCallPreferences({grokDelivery:{style:'bad',tone:11}}).grokDelivery, undefined);
  assert.equal(grokDeliveryInstructions({speed:1.15}), '');
  assert.deepEqual(normalizeCallPreferences({grokDelivery:conversationalDelivery}).grokDelivery, conversationalDelivery);
});
