import assert from 'node:assert/strict';
import test from 'node:test';
import { GreetingTiming, shouldSampleFrame } from './previewTiming';

function atRest() {
  const timing = new GreetingTiming();
  timing.sample(0, 0.02);
  timing.sample(40, 0.03);
  timing.sample(80, 0.02);
  return timing;
}

test('greeting timing ignores brief jitter and measures sustained movement against sound', () => {
  const timing = atRest();
  timing.sample(120, 0.11);
  timing.sample(160, 0.02);
  timing.sound = 200;
  timing.sample(280, 0.15);
  timing.sample(320, 0.12);
  assert.match(timing.result(), /80 ms after sound/);
});

test('movement before the first sound keeps its sign', () => {
  const timing = atRest();
  timing.sample(120, 0.12);
  timing.sample(160, 0.16);
  timing.sound = 180;
  assert.match(timing.result(), /60 ms before sound/);
});

test('missing idle frames or an isolated change cannot establish mouth timing', () => {
  const missing = new GreetingTiming();
  missing.sound = 100;
  for (let i = 1; i <= 4; i++) missing.sample(i * 100, i / 10);
  assert.match(missing.result(), /unavailable/);
  const stalled = atRest();
  stalled.sound = 100;
  stalled.sample(120, 0.15);
  stalled.sample(900, 0.16);
  assert.match(stalled.result(), /unavailable/);
});

test('keep adjacent video frames while waiting for a brief opening syllable', () => {
  for (const elapsed of [0, -5]) assert.equal(shouldSampleFrame(100, 100 + elapsed, true), false);
  for (const elapsed of [33, 40]) {
    assert.equal(shouldSampleFrame(100, 100 + elapsed, true), true);
    assert.equal(shouldSampleFrame(100, 100 + elapsed, false), false);
  }
  assert.equal(shouldSampleFrame(100, 166, false), true);
});
