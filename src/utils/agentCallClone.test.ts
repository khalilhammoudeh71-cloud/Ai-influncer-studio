import test from 'node:test';
import assert from 'node:assert/strict';
import { requestedCallClone, cloneDecision, describeClone, SampleMeter } from './agentCallClone';
import { VoiceAudioBuffer } from './voiceAudioCapture';

test('recognizes a direct first-person command and the requested enrollment provider', () => {
  for (const phrase of [
    'Clone my voice.',
    'Can you clone my voice from this call using ElevenLabs?',
    'Hey Super Agent, could you please clone my own voice?',
    'I want you to clone my voice from this call.',
    'Make a clone of my voice please.',
    'Um, yeah. Can you clone my voice using Eleven Labs?',
  ]) {
    assert.equal(requestedCallClone(phrase), 'elevenlabs', phrase);
  }
  assert.equal(requestedCallClone('Create a voice clone of me with Grok.'), 'grok-tts');
  assert.equal(requestedCallClone('I’d like to clone my voice using Mini Max now.'), 'minimax-clone');
});
test('does not silently choose a different model, enroll another person, or treat discussion or consent as a new command', () => {
  for (const phrase of [
    'Can you clone my voice with another provider?',
    'How do I clone my voice?',
    'Don’t clone my voice',
    'What if I ask you to clone my voice?',
    'Clone your voice',
    'Clone her voice',
    'Clone my voice and use it for Maya',
    'Someone said “clone my voice”',
    'Yes, clone my voice.',
    'Clone my voice? No, wait.',
    'I want to make a voice clone',
  ]) {
    assert.equal(requestedCallClone(phrase), undefined, phrase);
  }
});
test('only the explicit confirmed second utterance can approve a sample', () => {
  const decide = (text: string) => cloneDecision({ text, needsConfirmation: false });
  assert.equal(decide('Yes, clone my voice!'), 'approve');
  assert.equal(decide('Yes. Please clone my voice.'), 'approve');
  for (const text of [
    'yes',
    'go ahead',
    'clone my voice',
    'Yes clone my voice?',
    'Yes clone my voice and something else',
    'Say “Yes, clone my voice”',
  ])
    assert.equal(decide(text), 'unclear', text);
  for (const text of ['Cancel.', 'No', 'Yes clone my voice, no, wait', 'Don’t clone my voice'])
    assert.equal(decide(text), 'cancel', text);
  assert.equal(cloneDecision({ text: 'Yes, clone my voice.', needsConfirmation: true }), 'unclear');
  assert.equal(cloneDecision({ text: 'Yes, clone my voice.' }), 'unclear');
});
const loud = new Float32Array(1600).fill(0.03);
const quiet = new Float32Array(1600).fill(0.0001);
function feed(m: SampleMeter, frame: Float32Array, n: number) {
  for (let i = 1; i < n; i++) m.frame(frame, 16000);
  return m.frame(frame, 16000);
}
test('waits for sustained sample and a natural pause, trimming the initial and trailing quiet', () => {
  const m = new SampleMeter('sample');
  feed(m, quiet, 20);
  feed(m, loud, 66);
  assert.equal(feed(m, quiet, 22).done, false);
  assert.equal(feed(m, loud, 70).ready, true);
  const ready = feed(m, quiet, 22);
  assert.ok(ready.done);
  assert.ok(ready.start > 1700 && ready.start < 1800);
  assert.ok(ready.end - ready.trim > 1600);
});
test('silence, short clips and isolated background bursts do not qualify, long continuous audio stops', () => {
  assert.equal(feed(new SampleMeter('sample'), quiet, 102).expired, true);
  const m = new SampleMeter('sample');
  feed(m, loud, 10);
  feed(m, quiet, 82);
  feed(m, loud, 4);
  feed(m, quiet, 80);
  assert.equal(feed(m, loud, 2).ready, false);
  assert.equal(feed(m, quiet, 102).expired, true);
  assert.equal(feed(new SampleMeter('sample'), loud, 602).done, true);
  const d = new SampleMeter('decision');
  feed(d, loud, 9);
  assert.equal(feed(d, quiet, 12).done, true);
  assert.equal(feed(new SampleMeter('decision'), quiet, 85).expired, true);
});
test('mono sample is 24kHz within the inline upload budget and approval defaults to 16kHz', () => {
  const b = new VoiceAudioBuffer(48000, 65000);
  const frame = new Float32Array(4800).fill(0.15);
  for (let i = 1; i <= 600; i++) b.push(frame, 100 * i);
  const sample = b.wavSince(0, 60000, 24000)!;
  assert.equal(new DataView(sample.buffer).getUint32(24, true), 24000);
  assert.ok((sample.length * 4) / 3 < 4000000);
  b.clear();
  assert.equal(b.wavSince(0, 60000), undefined);
  for (let i = 1; i <= 10; i++) b.push(frame, 100 * i);
  const confirmation = b.wavSince(0, 1000)!;
  assert.equal(new DataView(confirmation.buffer).getUint32(24, true), 16000);
  assert.equal(confirmation.length, 32044);
});
test('a voice is ready only with provider evidence, other outcomes support checking without resubmission', () => {
  const base = { id: 'op', name: 'Caller' };
  for (const status of ['processing', 'submitting', 'unknown', 'verification_required', 'ready'] as const) {
    const note = describeClone('elevenlabs', { ...base, status });
    assert.equal(note.pending, true);
    assert.doesNotMatch(note.text, /is ready/);
  }
  assert.match(
    describeClone('grok-tts', { ...base, status: 'ready', voiceId: 'demo' }).text,
    /ready in your Grok voices/
  );
  assert.equal(
    describeClone('minimax-clone', { ...base, status: 'failed', message: 'No slots' }).text,
    'No slots'
  );
});
