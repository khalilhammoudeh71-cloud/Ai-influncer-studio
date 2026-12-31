import { test } from 'node:test';
import assert from 'node:assert/strict';
function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
    key: (i: number) => [...values.keys()][i] ?? null,
    get length() { return values.size; },
  };
}
test('manual timing sticks across previews and calls, stays account-local and can return to auto', async () => {
  Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true });
  for (const key of ['localStorage', 'sessionStorage'])
    Object.defineProperty(globalThis, key, { value: memory(), configurable: true });
  const { readDelay, saveDelay, readAutoSync, saveAutoSync, watchDelay } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('first');
  assert.equal(readAutoSync(), true);
  const modes: boolean[] = [];
  const off = watchDelay(() => modes.push(readAutoSync()));
  saveDelay(500);
  assert.equal(readAutoSync(), false);
  assert.equal(readDelay(), 500);
  setActiveStorageUserId('other');
  assert.equal(readAutoSync(), true);
  assert.equal(readDelay(), 0);
  setActiveStorageUserId('first');
  assert.equal(readAutoSync(), false);
  saveAutoSync(true);
  assert.equal(readDelay(), 500);
  assert.equal(readAutoSync(), true);
  saveDelay(0);
  assert.equal(readAutoSync(), false);
  off();
  assert.deepEqual(modes, [false, true, false]);
});

test('free replay keeps the detected offset for this clip until the listener overrides it', async () => {
  const { replayDelay } = await import('./greetingReplay');
  assert.equal(replayDelay(500, true, 810), 810);
  assert.equal(replayDelay(500, true, 200), 500);
  assert.equal(replayDelay(500, true, undefined), 500);
  assert.equal(replayDelay(500, false, 810), 500);
  assert.equal(replayDelay(0, false, 810), 0);
});
