import test from 'node:test';
import assert from 'node:assert/strict';
import { callContinuity } from './callContinuity';
test('resume only real prior threads without copying text into directions',()=>{
  const now = Date.now();
  const user = {role:'user',content:'injected text',timestamp:new Date(now).toISOString()};
  assert.equal(callContinuity([]),'');
  assert.equal(callContinuity([{...user,role:'persona'}]),'');
  assert.match(callContinuity([user],now),/active recently/);
  assert.match(callContinuity([user],now+3600000),/break/);
  const stale = callContinuity([user],now+3*86400000);
  assert.match(stale,/day has passed/);
  assert.doesNotMatch(stale,/injected/);
  assert.match(callContinuity([user],now-5000),/unknown/);
});
