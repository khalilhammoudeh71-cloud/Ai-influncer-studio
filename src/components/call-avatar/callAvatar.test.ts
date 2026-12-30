import test from 'node:test';
import assert from 'node:assert/strict';
import { fitWindow, resizeWindow } from './windowSize';
import { quiet, speechPose, easePose } from './motion';
import { callPortraits } from './portraits';

test('floating avatar begins near the right edge and grows from its lower left grip', () => {
  const view = { width: 1376, height: 1032 };
  const rect = fitWindow(view);
  assert.equal(rect.x + rect.width, view.width - 16);
  assert.equal(rect.y * 2 + rect.height, view.height);
  const larger = resizeWindow(view, rect, rect.width + 80);
  assert.equal(larger.x + larger.width, rect.x + rect.width);
  assert.equal(larger.y, rect.y);
  assert.equal(larger.width, rect.width + 80);
  assert.deepEqual(resizeWindow(view, larger, rect.width), rect);
});

test('size and position stay inside a smaller screen or above a software keyboard', () => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [390, 250],
    [719, 705],
    [1440, 900],
  ]) {
    const view = { width, height };
    for (const desired of [
      { x: -700, y: 1600, width: 5 },
      { x: 1888, y: -32, width: 4096 },
    ]) {
      const r = fitWindow(view, desired);
      assert.ok(r.x >= 8 && r.x + r.width <= width - 8);
      assert.ok(r.y >= 8 && r.y + r.height <= height - 8);
      assert.ok(Math.abs(r.width - r.height * 0.6) < 1);
      assert.ok(r.width >= r.min && r.width <= r.max);
    }
  }
});

test('saved widths can be restored without saving a previous screen position', () => {
  const view = { width: 1400, height: 1080 };
  assert.equal(fitWindow(view, { width: 572 }).width, 572);
  assert.equal(fitWindow(view, { width: 572 }).x, 812);
  assert.equal(fitWindow({ width: 380, height: 810 }, { width: 572 }).width, 364);
});

test('start with the main photograph and never fall back to a different person', () => {
  assert.deepEqual(callPortraits({ referenceImage: 'main', avatar: 'other' }), ['main', 'other']);
  assert.deepEqual(callPortraits(undefined, true), ['/sample_persona_portrait.jpg']);
  assert.deepEqual(callPortraits(undefined), []);
  assert.deepEqual(callPortraits({ avatar: 'unapproved', identityReferences: [] }, true), []);
  const refs = {
    referenceImage: 'main',
    identityReferences: [
      { image: 'main', view: 'three-quarter' as const, approved: true },
      { image: 'second', view: 'front' as const, approved: true },
      { image: 'other', view: 'front' as const, approved: false },
    ],
  };
  assert.deepEqual(callPortraits(refs), ['main', 'second']);
  refs.identityReferences[0].approved = false;
  assert.deepEqual(callPortraits(refs), ['second']);
});

test('silence and closed lips override the spectral fallback', () => {
  assert.deepEqual(speechPose(0, { aa: 1 }, 1, 0), quiet);
  assert.deepEqual(speechPose(0.17, { PP: 0.65 }, 1, 0), quiet);
  assert.ok(speechPose(0.17, {}, 1, 0).open > 0.4);
});

test('distinct vowels and lip contacts follow the spoken sounds', () => {
  const pose = (name: string) => speechPose(0.16, { [name]: 0.65 }, 0, 0);
  assert.ok(pose('aa').open > pose('I').open);
  assert.ok(pose('O').round > pose('E').round);
  assert.ok(pose('E').wide > pose('U').wide);
  assert.ok(pose('FF').bite > 0.8);
  assert.ok(easePose(pose('aa'), quiet, 160).open < 0.01);
});
