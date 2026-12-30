import assert from 'node:assert/strict';
import test from 'node:test';
import { speakerTracks, speakerWindows } from '../../shared/voiceIsolation';
import { enhanceVoice, DEFAULT_VOICE_MIX } from './voiceEnhancer';

const word = (speaker_id:string, start:number, end:number) => ({speaker_id, start, end, type:'word'});
const tracks = speakerTracks([
  word('guest', 0.7, 1.1), word('host', 1.12, 1.7), word('host', 0.1, 0.4), word('host', 0.42, 0.6),
  word('host', 1.5, 1.9), word('guest', 2.1, 2.4),
  {...word('guest', 3, 9), type:'audio_event'}, {...word('guest', 10, 18), type:'spacing'},
  word('bad', -1, 5), word('bad', 0, Infinity), null,
]);

test('rank on actual speaking time, excluding events, spacing and duplicate overlapping timestamps', () => {
  assert.equal(tracks.length, 2);
  assert.deepEqual(tracks[0].ranges, [{start:0.1,end:0.6}, {start:1.12,end:1.9}]);
  assert.ok(Math.abs(tracks[0].seconds - 1.26) < 0.0001);
  assert.deepEqual(speakerTracks(undefined), []);
});

test('padding cannot cross into the next speaker’s turn', () => {
  const [first, second] = speakerWindows(tracks, 0);
  assert.equal(first.end, 0.7);
  assert.equal(second.start, 1.1);
  assert.equal(speakerWindows(tracks, 1)[0].end, 1.12);
});

const rate = 24000;
const input = Float32Array.from({length:rate * 3}, (_,i) => 0.028 * Math.sin(i * 0.125));
const peak = (samples: Float32Array, time:number) => {
  let level = 0;
  for (const s of samples.slice(Math.floor(time*rate), Math.floor((time+0.05)*rate))) level = Math.max(level, Math.abs(s));
  return level;
};

test('mute alternate voices and pauses, level quiet speech and preserve video timing', () => {
  const source = input.slice();
  const main = enhanceVoice(input, rate, tracks, DEFAULT_VOICE_MIX);
  assert.equal(main.samples.length, input.length);
  assert.ok(peak(main.samples, 0.2) > peak(input, 0.2) * 2);
  assert.equal(peak(main.samples, 0.8), 0);
  assert.equal(peak(main.samples, 2.7), 0);
  const guest = enhanceVoice(input, rate, tracks, {...DEFAULT_VOICE_MIX, speaker:1});
  assert.equal(peak(guest.samples, 0.2), 0);
  assert.ok(peak(guest.samples, 0.8) > 0.028);
  assert.deepEqual(input, source);
});

test('all voices or missing timings preserve speech, zero strength bypasses processing below the limiter', () => {
  for (const [list, speaker] of [[tracks, -1], [[], 0]] as const) {
    const result = enhanceVoice(input, rate, [...list], {strength:0, gainDb:0, speaker});
    assert.deepEqual(result.samples, input);
  }
});

test('volume trim acts on audio, peaks stay below -1 dBFS and silence stays silent', () => {
  const quiet = enhanceVoice(input, rate, [], {strength:0, gainDb:-6, speaker:-1});
  assert.ok(Math.abs(quiet.peak - 0.014) < 0.0002);
  const hot = enhanceVoice(Float32Array.from(input, value => value*50), rate, [], {strength:0, gainDb:6, speaker:-1});
  assert.ok(hot.peak > 0.88 && hot.peak <= 0.89126);
  const silent = enhanceVoice(new Float32Array(rate), rate, [], DEFAULT_VOICE_MIX);
  assert.equal(silent.peak, 0);
});
