import test from 'node:test';
import assert from 'node:assert/strict';
import {speechPreflight} from './speechPreflight';

test('one timeout during a read recovers before synthesis', async () => {
  let reads = 0;
  const result = await speechPreflight(async () => {
    if (++reads === 1) throw {cause:{code:'57014'}};
    return 'verified';
  }, new AbortController().signal);
  assert.equal(result,'verified');
  assert.equal(reads,2);
});
test('persistent timeouts stop after two reads and hide query parameters', async () => {
  let reads = 0;
  await assert.rejects(speechPreflight(async () => {
    reads++;
    throw {message:'private query',cause:new Error('timeout exceeded when trying to connect')};
  }, new AbortController().signal), {status:503,message:/^Studio timed out/});
  assert.equal(reads,2);
});
test('access errors and hangups are never retried', async () => {
  const controller = new AbortController();
  let reads = 0;
  await assert.rejects(speechPreflight(async () => { reads++; throw new Error('denied'); },controller.signal), /denied/);
  await assert.rejects(speechPreflight(async () => {
    reads++;
    controller.abort();
    throw {cause:{code:'57014'}};
  },controller.signal),{name:'AbortError'});
  assert.equal(reads,2);
});
