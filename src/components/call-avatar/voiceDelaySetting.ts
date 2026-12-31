import { accountLocalStorage, getActiveStorageUserId } from '../../utils/accountStorage';
import { voiceDelay } from './voiceDelay';

// Local to this browser and account. Headphone timing can differ across devices.
const key = 'live-avatar-voice-delay-ms';
const changed = 'live-avatar-voice-delay-change';
let temporary: { user: string | null; value: number } | undefined;

export function readDelay() {
  if (temporary && temporary.user === getActiveStorageUserId()) return temporary.value;
  try {
    return voiceDelay(Number(accountLocalStorage.getItem(key)));
  } catch {
    return 0;
  }
}

export function saveDelay(ms: number) {
  const value = voiceDelay(ms);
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
  window.dispatchEvent(new Event(changed));
}

export function watchDelay(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(key + ':')) update();
  };
  window.addEventListener(changed, update);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener('storage', onStorage);
  };
}
