import assert from 'node:assert/strict';
import test from 'node:test';
import { StudioVoiceTurns } from './studioVoiceTurns';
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
