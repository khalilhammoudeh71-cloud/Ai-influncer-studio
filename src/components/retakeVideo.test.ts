import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRange,replacementTime} from './retakeVideo';
test('only frames within selected interval are replaced and retimed',()=>{
  checkRange(4,6,10);
  assert.equal(replacementTime(3.99,4,6,5),null);
  assert.equal(replacementTime(4,4,6,5),0);
  assert.equal(replacementTime(5,4,6,5),2.5);
  assert.equal(replacementTime(6,4,6,5),null);
});
test('bad time ranges are blocked before sending media',()=>{
  for(const [a,b] of [[-1,1],[3,3],[5,4],[1,11],[NaN,2]])assert.throws(()=>checkRange(a,b,10));
});

import {cutWeight} from './retakeVideo';
import {detailLoss} from './obstructionRepair';

test('retakes fade only along boundaries with original footage',()=>{
  assert.equal(cutWeight(0,0,4,4),1);
  assert.equal(cutWeight(2,1,3,4),1);
  assert.equal(cutWeight(1,1,3,4),0);
  assert.ok(cutWeight(2.95,1,3,4)<.5);
  assert.equal(cutWeight(3.99,1,4,4),1);
});
test('detail loss needs a large change and matching clear frames on both sides',()=>{
  const grid=(x:number)=>new Float32Array(24*24).fill(x);
  const clear={mean:grid(75),detail:grid(12)},blur={mean:grid(145),detail:grid(1)};
  assert.equal(detailLoss(clear,blur,clear),true);
  assert.equal(detailLoss(clear,clear,clear),false);
  assert.equal(detailLoss(clear,blur,blur),false);
  blur.detail.fill(12,15);
  assert.equal(detailLoss(clear,blur,clear),false);
});
