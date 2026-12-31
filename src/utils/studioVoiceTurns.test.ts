import assert from 'node:assert/strict';
import test from 'node:test';
import { BrowserSpeechWatch, StudioVoiceTurns } from './studioVoiceTurns';
import { VoiceAudioBuffer } from './voiceAudioCapture';

function fixture() {
  const turns = new StudioVoiceTurns();
  const buffer = new VoiceAudioBuffer(16000, 16000);
  let time = 1000;
  function frames(count: number, amplitude: number) {
    const output: Uint8Array[] = [];
    for (let i = 0; i < count; i++) {
      time += 50;
      const pcm = new Float32Array(800).fill(amplitude);
      buffer.push(pcm, time);
      const turn = turns.frame(pcm, 16000, time);
      if (!turn) continue;
      const audio = buffer.wavSince(turn.start, turn.end);
      if (audio) output.push(audio);
      buffer.clear();
    }
    return output;
  }
  return { frames, stop: () => { turns.reset(); buffer.clear(); } };
}

test('hands-free capture sends each speech turn after a pause without a second click', () => {
  const { frames } = fixture();
  assert.equal(frames(20, 0).length, 0);
  assert.equal(frames(12, 0.08).length, 0);
  assert.equal(frames(10, 0).length, 0);
  assert.equal(frames(4, 0).length, 1);
  assert.equal(frames(10, 0.08).length, 0);
  assert.equal(frames(15, 0).length, 1);
});

test('quiet audio, short noise and a reset do not submit a turn', () => {
  const { frames, stop } = fixture();
  assert.equal(frames(30, 0.005).length, 0);
  assert.equal(frames(1, 0.1).length, 0);
  assert.equal(frames(15, 0).length, 0);
  frames(12, 0.08);
  stop();
  assert.equal(frames(15, 0).length, 0);
});

test('long speech is bounded by the server upload limit', () => {
  const { frames } = fixture();
  const [audio] = frames(305, 0.08);
  assert(audio);
  assert(audio.length <= 44 + 16000 * 2 * 16);
});

test('a browser can report a working mic yet return no words', () => {
  const watch = new BrowserSpeechWatch();
  for (let t = 0; t <= 700; t += 40) watch.sample(t, true);
  assert.equal(watch.sample(720, false), 'hearing');
  assert.equal(watch.sample(2800, false), 'stalled');
  watch.transcript(2900);
  assert.equal(watch.sample(3000, false), 'quiet');
});

test('do not flag silence, a click or a recognized turn as a failed transcript', () => {
  const watch = new BrowserSpeechWatch();
  watch.sample(100, true);
  watch.sample(145, false);
  assert.equal(watch.sample(3500, false), 'quiet');
  for (let t = 4000; t < 4500; t += 25) watch.sample(t, true);
  watch.transcript(4500);
  for (let t = 4500; t < 4900; t += 25) watch.sample(t, true);
  assert.equal(watch.sample(8000, false), 'quiet');
  for (let t = 8100; t < 8600; t += 25) watch.sample(t, true);
  watch.reset();
  assert.equal(watch.sample(11000, false), 'quiet');
});
