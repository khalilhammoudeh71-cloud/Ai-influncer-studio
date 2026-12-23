import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesSwapRegion} from './swapFraming';

const target={x:.5,y:.5,width:1/2.15};
test('allows a turned face and small scale changes',()=>{
  assert.equal(matchesSwapRegion(target,{x:.54,y:.47,width:.42}),true);
});
test('rejects an entire donor scene pasted into the gym portrait',()=>{
  assert.equal(matchesSwapRegion(target,{x:.502,y:.307,width:.108}),false);
  assert.equal(matchesSwapRegion(target,{...target,width:.108}),false);
});
test('rejects displaced or enlarged faces',()=>{
  assert.equal(matchesSwapRegion(target,{...target,x:.79}),false);
  assert.equal(matchesSwapRegion(target,{...target,width:.91}),false);
});
