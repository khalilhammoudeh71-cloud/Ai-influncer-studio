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
