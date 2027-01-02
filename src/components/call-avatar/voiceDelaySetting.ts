import { accountLocalStorage, getActiveStorageUserId } from '../../utils/accountStorage';
import { phraseStartMs } from './phraseSync';
import { maxPictureDelay } from './pictureDelay';
import { maxDelay, speechLeadIn, voiceDelay } from './voiceDelay';

// Local to this browser and account. Headphone timing can differ across devices.
const key = 'live-avatar-voice-delay-ms';
const modeKey = 'live-avatar-sync-mode';
const changed = 'live-avatar-voice-delay-change';
let temporary: { user: string | null; value: number } | undefined;

type SyncMode = 'original' | 'adaptive' | 'phrase' | 'fixed';
let mode: { user: string | null; value: SyncMode } | undefined;

export function readSyncMode(): SyncMode {
  if (mode && mode.user === getActiveStorageUserId()) return mode.value;
  try {
    const saved = accountLocalStorage.getItem(modeKey);
    // Legacy 'auto' was the default, not a request to split the tracks.
    return saved === 'phrase' || saved === 'adaptive' || saved === 'fixed' ? saved : 'original';
  } catch { return 'original'; }
}

export function readAutoSync() {
  return readSyncMode() === 'adaptive';
}

export function saveSyncMode(value: SyncMode) {
  const user = getActiveStorageUserId();
  mode = { user, value };
  if (user) {
    try {
      accountLocalStorage.setItem(modeKey, value);
      mode = undefined;
    } catch { /* Keep this session usable without storage. */ }
  }
  window.dispatchEvent(new Event(changed));
}

// Store the two directions in one signed setting. Positive delays the
// speaker, negative delays the display. Old audio preferences still work.
function offset(ms: number) {
  return ms < 0 && ms >= -maxPictureDelay ? ms : voiceDelay(ms);
}

// Use the active offset, including a correction made by the automatic
// tracker. Undo a hold on the opposite track before adding a new one.
export function nudgeOffset(current: number, delta: number) {
  return Math.max(-maxPictureDelay, Math.min(maxDelay, current + delta));
}

export function readOffset() {
  if (temporary && temporary.user === getActiveStorageUserId()) return temporary.value;
  try {
    return offset(Number(accountLocalStorage.getItem(key)));
  } catch {
    return 0;
  }
}

export function readDelay() {
  return Math.max(0, readOffset());
}

export function playbackDelay() {
  const current = readSyncMode();
  return current === 'original' || current === 'phrase' ? 0 : current === 'adaptive' ? speechLeadIn : readDelay();
}

export function readPictureDelay() {
  const mode = readSyncMode();
  return mode === 'phrase' ? phraseStartMs : mode === 'fixed' ? Math.max(0, -readOffset()) : 0;
}

export function saveDelay(ms: number) {
  const value = offset(ms);
  const user = getActiveStorageUserId();
  temporary = { user, value };
  try {
    if (user) {
      accountLocalStorage.setItem(key, String(value));
      temporary = undefined;
    }
  } catch {
    // Keep the adjustment usable when site storage is unavailable.
  }
  saveSyncMode('fixed');
}

export function watchDelay(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(key + ':') || event.key.startsWith(modeKey + ':')) update();
  };
  window.addEventListener(changed, update);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener('storage', onStorage);
  };
}
