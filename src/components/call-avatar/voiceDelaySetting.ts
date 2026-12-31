import { accountLocalStorage, getActiveStorageUserId } from '../../utils/accountStorage';
import { maxPictureDelay } from './pictureDelay';
import { speechLeadIn, voiceDelay } from './voiceDelay';

// Local to this browser and account. Headphone timing can differ across devices.
const key = 'live-avatar-voice-delay-ms';
const modeKey = 'live-avatar-sync-mode';
const changed = 'live-avatar-voice-delay-change';
let temporary: { user: string | null; value: number } | undefined;

let mode: { user: string | null; automatic: boolean } | undefined;

export function readAutoSync() {
  if (mode && mode.user === getActiveStorageUserId()) return mode.automatic;
  try { return accountLocalStorage.getItem(modeKey) !== 'fixed'; }
  catch { return true; }
}

export function saveAutoSync(automatic: boolean) {
  const user = getActiveStorageUserId();
  mode = { user, automatic };
  if (user) {
    try {
      accountLocalStorage.setItem(modeKey, automatic ? 'auto' : 'fixed');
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
  return readAutoSync() ? Math.max(speechLeadIn, readDelay()) : readDelay();
}

export function readPictureDelay() {
  return readAutoSync() ? 0 : Math.max(0, -readOffset());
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
  saveAutoSync(false);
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
