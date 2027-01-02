import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeMaskPixels} from './inpaintMask';

test('only painted pixels are marked for editing, including translucent strokes', () => {
  const brush = new Uint8ClampedArray([0,0,0,0, 236,72,153,191, 0,0,0,0]);
  const alpha = brush.slice();
  encodeMaskPixels(brush, false);
  assert.deepEqual([...brush], [0,0,0,255, 255,255,255,255, 0,0,0,255]);
  encodeMaskPixels(alpha, true);
  assert.deepEqual([...alpha], [0,0,0,255, 0,0,0,0, 0,0,0,255]);
});

test('empty or fully erased masks block submission', () => {
  assert.throws(() => encodeMaskPixels(new Uint8ClampedArray(12), true), /Paint the area/);
});
