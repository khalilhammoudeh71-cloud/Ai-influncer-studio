import test from 'node:test';
import assert from 'node:assert/strict';
import { GeminiNativeCall, geminiLiveSocketUrl, geminiPcm } from './geminiNativeCall';

test('Gemini connects only with ephemeral tokens and sends little-endian audio', () => {
  assert.throws(() => geminiLiveSocketUrl('long-lived-key'), /invalid call token/);
  const url = geminiLiveSocketUrl('auth_tokens/fake');
  assert.equal(url.origin, 'wss://generativelanguage.googleapis.com');
  assert.match(url.pathname, /v1beta.*BidiGenerateContentConstrained$/);
  assert.equal(url.searchParams.get('access_token'), 'auth_tokens/fake');
  assert.deepEqual([...Buffer.from(geminiPcm(new Float32Array([-1, 0, 1])), 'base64')], [0,128,0,0,255,127]);
});

test('Gemini commits both sides of a turn and ignores audio transcript after interruption', () => {
  const messages: string[] = [];
  const states: string[] = [];
  const call = new GeminiNativeCall({ message: m => messages.push(m.content), state: s => states.push(s), error: () => {},
    tool: async () => ({}), metric: () => {} });
  call.receive({ setupComplete: {} });
  call.receive({ serverContent: { inputTranscription: { text: 'User request', finished: true } } });
  call.receive({ serverContent: { outputTranscription: { text: 'First reply' }, turnComplete: true } });
  call.receive({ serverContent: { outputTranscription: { text: 'Interrupted reply' } } });
  call.receive({ serverContent: { interrupted: true } });
  call.receive({ serverContent: { outputTranscription: { text: 'Late reply' }, turnComplete: true } });
  call.end();
  call.receive({ serverContent: { inputTranscription: { text: 'Late user' }, turnComplete: true } });
  assert.equal(states[0], 'listening');
  assert.deepEqual(messages, ['User request', 'First reply', 'Interrupted reply\n[Voice reply interrupted; some text may not have played.]']);
});

test('interrupting queued audio after turnComplete preserves the next reply', () => {
  const messages = new Map<string,string>();
  const call = new GeminiNativeCall({ message: m => messages.set(m.id!,m.content), state: () => {}, error: () => {},
    tool: async () => ({}), metric: () => {} });
  call.receive({ setupComplete: {} });
  const sources = call.avatarOutput().sources;
  sources.add({ stop() {}, disconnect() {} } as AudioBufferSourceNode);
  const reply = (text:string) => call.receive({ serverContent: { outputTranscription: { text }, turnComplete: true } });
  reply('First');
  call.interrupt();
  assert.equal(sources.size,0);
  reply('Second');
  call.end();
  assert.deepEqual([...messages.values()], ['First\n[Voice reply interrupted; some text may not have played.]', 'Second']);
});
