import test from 'node:test';
import assert from 'node:assert/strict';
import { easePose, quiet, speechPose } from './motion';
import { lipMotion } from './articulation';

test('the original smile rests exactly, closes for a lip seal and opens proportionally', () => {
  const face = 300;
  for (const [width, resting] of [[90, 1], [120, 14], [160, 19]]) {
    assert.equal(lipMotion(quiet, 0, resting, width, face).gap, resting);
    const closed = speechPose(.15, {PP: 1}, 0, 0);
    assert.equal(lipMotion(closed, 1, resting, width, face).gap, 0);
    const vowel = lipMotion(speechPose(.15, {aa: 1}, 0, 0), 1, resting, width, face);
    assert.ok(vowel.gap > resting && vowel.gap <= Math.min(.24 * width, .09 * face));
    assert.ok(lipMotion(speechPose(.15, {U: 1}, 0, 0), 1, resting, width, face).gap < vowel.gap);
  }
});

test('a single spike cannot snap the jaw fully open, but a sustained vowel still articulates', () => {
  const vowel = speechPose(.15, {aa: .65}, 0, 0);
  const pose = easePose(quiet, vowel, 16);
  assert.ok(pose.open > .2 && pose.open < .39);
  assert.ok(easePose(pose, vowel, 110).open > .9);
});
