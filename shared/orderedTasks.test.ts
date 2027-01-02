import assert from 'node:assert/strict';
import test from 'node:test';
import { runInOrder } from './orderedTasks';

test('ordered work finishes each item before starting the next', async () => {
  const events: string[] = [];
  await runInOrder(['a','b'], async (name, i) => {
    events.push(name);
    await Promise.resolve();
    events.push(String(i));
  });
  assert.deepEqual(events, ['a','0','b','1']);
});

test('a rejected task stops later paid jobs from starting', async () => {
  const seen: number[] = [];
  await assert.rejects(runInOrder([1,2,3], async item => {
    seen.push(item);
    if (item === 2) throw new Error('cancelled');
  }), /cancelled/);
  assert.deepEqual(seen, [1,2]);
});
