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
  assert.equal(replayDelay(40, true, -140), -140);
  assert.equal(replayDelay(85, false, -140), 85);
});

test('audio and picture offsets are mutually exclusive and reset does not turn on auto', async () => {
  const { readDelay, readPictureDelay, saveDelay, readAutoSync, saveAutoSync } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('first');
  saveDelay(-35);
  assert.equal(readPictureDelay(), 35);
  assert.equal(readDelay(), 0);
  saveAutoSync(true);
  assert.equal(readPictureDelay(), 0);
  assert.equal(readDelay(), 0);
  saveAutoSync(false);
  assert.equal(readPictureDelay(), 35);
  saveDelay(20);
  assert.equal(readPictureDelay(), 0);
  assert.equal(readDelay(), 20);
  saveDelay(0);
  assert.equal(readAutoSync(), false);
  assert.equal(readDelay() + readPictureDelay(), 0);
});

test('a fresh automatic call buffers one frame while manual zero, voice and picture are exact', async () => {
  const { playbackDelay, readPictureDelay, saveDelay, saveAutoSync } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('fresh');
  assert.equal(playbackDelay(), 40);
  saveDelay(0);
  assert.equal(playbackDelay(), 0);
  saveDelay(15);
  assert.equal(playbackDelay(), 15);
  saveDelay(-15);
  assert.equal(playbackDelay(), 0);
  assert.equal(readPictureDelay(), 15);
  saveAutoSync(true);
  assert.equal(playbackDelay(), 40);
  assert.equal(readPictureDelay(), 0);
});

test('a previous large manual correction cannot pin automatic playback behind the picture', async () => {
  const { playbackDelay, readDelay, saveDelay, saveAutoSync } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('manual-then-auto');
  saveDelay(500);
  saveAutoSync(true);
  assert.equal(playbackDelay(), 40);
  assert.equal(readDelay(), 500);
  saveAutoSync(false);
  assert.equal(playbackDelay(), 500);
});
