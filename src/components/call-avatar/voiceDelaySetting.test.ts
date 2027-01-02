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
  const { readDelay, saveDelay, readAutoSync, saveSyncMode, watchDelay } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('first');
  assert.equal(readAutoSync(), false);
  const modes: boolean[] = [];
  const off = watchDelay(() => modes.push(readAutoSync()));
  saveDelay(500);
  assert.equal(readAutoSync(), false);
  assert.equal(readDelay(), 500);
  setActiveStorageUserId('other');
  assert.equal(readAutoSync(), false);
  assert.equal(readDelay(), 0);
  setActiveStorageUserId('first');
  assert.equal(readAutoSync(), false);
  saveSyncMode('adaptive');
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
  const { readDelay, readPictureDelay, saveDelay, readAutoSync, saveSyncMode } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('first');
  saveDelay(-35);
  assert.equal(readPictureDelay(), 35);
  assert.equal(readDelay(), 0);
  saveSyncMode('adaptive');
  assert.equal(readPictureDelay(), 0);
  assert.equal(readDelay(), 0);
  saveSyncMode('fixed');
  assert.equal(readPictureDelay(), 35);
  saveDelay(20);
  assert.equal(readPictureDelay(), 0);
  assert.equal(readDelay(), 20);
  saveDelay(0);
  assert.equal(readAutoSync(), false);
  assert.equal(readDelay() + readPictureDelay(), 0);
});

test('opt-in lip tracking buffers two 25 fps frames while manual zero, voice and picture are exact', async () => {
  const { playbackDelay, readPictureDelay, saveDelay, saveSyncMode } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('fresh');
  saveSyncMode('adaptive');
  assert.equal(playbackDelay(), 80);
  saveDelay(0);
  assert.equal(playbackDelay(), 0);
  saveDelay(15);
  assert.equal(playbackDelay(), 15);
  saveDelay(-15);
  assert.equal(playbackDelay(), 0);
  assert.equal(readPictureDelay(), 15);
  saveSyncMode('adaptive');
  assert.equal(playbackDelay(), 80);
  assert.equal(readPictureDelay(), 0);
});

test('a previous large manual correction cannot pin automatic playback behind the picture', async () => {
  const { playbackDelay, readDelay, saveDelay, saveSyncMode } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('manual-then-auto');
  saveDelay(500);
  saveSyncMode('adaptive');
  assert.equal(playbackDelay(), 80);
  assert.equal(readDelay(), 500);
  saveSyncMode('fixed');
  assert.equal(playbackDelay(), 500);
});

test('Voice later always moves the speaker later relative to the picture, including across zero', async () => {
  const { nudgeOffset, saveDelay, readOffset, playbackDelay, readPictureDelay, readAutoSync } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('relative-timing');
  for (const ms of [-500, -120, -20, 0, 80, 440, 1495]) {
    saveDelay(nudgeOffset(ms, 40));
    assert.equal(readOffset(), Math.min(ms + 40, 1500));
    assert.equal(playbackDelay() - readPictureDelay(), readOffset());
    assert.equal(readAutoSync(), false);
    saveDelay(nudgeOffset(ms, -40));
    assert.equal(readOffset(), Math.max(ms - 40, -500));
  }
});

test('original timing replaces the legacy tracker and ignores old voice and picture corrections', async () => {
  const { readSyncMode, readAutoSync, saveSyncMode, playbackDelay, readPictureDelay, saveDelay } = await import('./voiceDelaySetting');
  const { accountLocalStorage, setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('native');
  assert.equal(readSyncMode(), 'original');
  for (const ms of [-200, 440]) {
    saveDelay(ms);
    assert.equal(readSyncMode(), 'fixed');
    accountLocalStorage.setItem('live-avatar-sync-mode', 'auto');
    assert.equal(readSyncMode(), 'original');
    assert.equal(readAutoSync(), false);
    assert.equal(playbackDelay(), 0);
    assert.equal(readPictureDelay(), 0);
    saveSyncMode('adaptive');
    assert.ok(readAutoSync());
    saveSyncMode('original');
    assert.equal(playbackDelay() + readPictureDelay(), 0);
    assert.equal(readSyncMode(), 'original');
  }
});

test('one-millisecond steps persist exactly and switch tracks at zero', async () => {
  const { nudgeOffset, saveDelay, readOffset, playbackDelay, readPictureDelay } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('fine-timing');
  for (const ms of [-499, -142, -1, 0, 1, 142, 1499]) {
    for (const step of [-1, 1]) {
      saveDelay(nudgeOffset(ms, step));
      assert.equal(readOffset(), ms + step);
      assert.equal(playbackDelay(), Math.max(0, ms + step));
      assert.equal(readPictureDelay(), Math.max(0, -(ms + step)));
    }
  }
});

test('phrase timing starts picture-only and preserves the previous manual setting and account scope', async () => {
  const { readSyncMode, readOffset, playbackDelay, readPictureDelay, saveSyncMode, saveDelay } = await import('./voiceDelaySetting');
  const { setActiveStorageUserId } = await import('../../utils/accountStorage');
  setActiveStorageUserId('phrases');
  saveDelay(350);
  saveSyncMode('phrase');
  assert.equal(readSyncMode(), 'phrase');
  assert.equal(playbackDelay(), 0);
  assert.equal(readPictureDelay(), 140);
  assert.equal(readOffset(), 350);
  setActiveStorageUserId('unadjusted');
  assert.equal(readSyncMode(), 'original');
  setActiveStorageUserId('phrases');
  assert.equal(readSyncMode(), 'phrase');
  saveDelay(-117);
  assert.equal(readPictureDelay(), 117);
  assert.equal(readSyncMode(), 'fixed');
});
