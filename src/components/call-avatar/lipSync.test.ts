import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateDelay, LipSyncCheck, quietAdjustment, type Sample } from './lipSync';
import { voiceDelay } from './voiceDelay';

function greeting(first: number, second = first) {
  const sound: Sample[] = [], mouth: Sample[] = [];
  const peaks = [330, 630, 840, 1350, 1490, 1670, 2120, 2350, 2860, 2990, 3140, 3670, 3900];
  const amplitude = (time: number) => peaks.reduce((v, peak) => Math.max(v, 1 - Math.abs(peak - time) / 110), 0);
  for (let t = 0; t < 5800; t += 16) sound.push([t, amplitude(t) * .15]);
  for (let t = 0; t < 5800; t += 40) {
    const time = t + 4 * Math.sin(t);
    const level = amplitude(time - (time < 2200 + first ? first : second));
    mouth.push([time, .04 + .2 * Math.sqrt(level) + .007 * Math.cos(t)]);
  }
  return { sound, mouth };
}

for (const lag of [0, 20, 400, 780, 1200]) {
  test('estimate a consistent ' + lag + ' ms voice lead over several phrases', () => {
    const { sound, mouth } = greeting(lag);
    const estimate = estimateDelay(sound, mouth);
    assert.ok(estimate !== undefined && Math.abs(estimate - lag) <= 20);
    assert.equal(voiceDelay(estimate), estimate);
  });
}

test('do not guess from missing landmarks, a still face, silence or a changing offset', () => {
  const { sound, mouth } = greeting(40, 480);
  assert.equal(estimateDelay(sound, mouth), undefined);
  assert.equal(estimateDelay(sound, mouth.slice(0, 8)), undefined);
  assert.equal(estimateDelay([], mouth), undefined);
  assert.equal(estimateDelay(sound, mouth.map(([t]) => [t, 0.1])), undefined);
  assert.equal(estimateDelay(sound.map(([t]) => [t, 0]), mouth), undefined);
});

test('short pauses in buffered audio allow partial changes without cutting through speech', () => {
  const samples: Sample[] = Array.from({ length: 81 }, (_, i) => [i * 10, i >= 24 && i <= 42 ? 0 : .1]);
  const partial = quietAdjustment(samples, 800, 500, 200);
  assert.ok(partial <= 450 && partial >= 380);
  assert.equal(quietAdjustment(samples, 800, 200, 500), 200);
  assert.equal(quietAdjustment([], 800, 500, 200), 500);
});

test('follow a changing lead through pauses without changing timing inside words', () => {
  let current = 0, offset = 0;
  const history: Sample[] = [];
  const shifts: number[] = [];
  const check = new LipSyncCheck({
    current: () => current,
    apply: ms => {
      const when = history[history.length - 1][0];
      assert.ok(history.every(([t, level]) => when - t < Math.min(current, ms) ||
        when - t > Math.max(current, ms) || level < .003));
      current = ms;
      shifts.push(ms);
    },
  });
  for (const target of [100, 100, 260, 260, 260]) {
    const { sound, mouth } = greeting(target);
    let j = 0;
    for (const [t, level] of sound) {
      while (j < mouth.length && mouth[j][0] <= t) {
        const [at, aperture] = mouth[j++];
        check.opening(at + offset, aperture);
      }
      history.push([t + offset, level]);
      check.level(t + offset, level);
    }
    // Correct during the first phrase at the new offset, before the old
    // ten-second history has rolled out of the estimator.
    if (target === 260) assert.ok(Math.abs(current - target) <= 20, 'Stale delay ' + current);
    offset += 5808;
  }
  assert.ok(shifts.some(ms => Math.abs(ms - 100) <= 20));
  assert.ok(Math.abs(current - 260) <= 20);
});

test('a late voice and a motionless video never trigger auto sync', () => {
  const { sound, mouth } = greeting(-200);
  assert.equal(estimateDelay(sound, mouth), undefined);
  const check = new LipSyncCheck({ current: () => 0, apply: () => assert.fail() });
  sound.forEach(([t, level]) => { check.opening(t, .07); check.level(t, level); });
  assert.equal(check.result().suggested, undefined);
});

test('reuse confirmed timing for the next reply only while the speaker is still aligned', () => {
  let delay = 0;
  const check = new LipSyncCheck({ current: () => delay, apply: ms => { delay = ms; } });
  const { sound, mouth } = greeting(540);
  assert.equal(check.aligned(0), false);
  let i = 0;
  for (const [time, rms] of sound) {
    while (i < mouth.length && mouth[i][0] <= time) check.opening(...mouth[i++]);
    check.level(time, rms);
  }
  assert.ok(Math.abs(delay - 540) <= 20);
  assert.equal(check.aligned(8000), true);
  assert.equal(check.aligned(50000), false);
  delay = 60;
  assert.equal(check.aligned(8000), false);
});
