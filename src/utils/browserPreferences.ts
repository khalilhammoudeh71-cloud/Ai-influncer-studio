// Only use for optional browser writes. Never treat an unsaved draft as saved.
export function tryBrowserWrite(write: () => void): boolean {
  try {
    write();
    return true;
  } catch (error) {
    if (error instanceof Error && ['QuotaExceededError', 'SecurityError'].includes(error.name)) return false;
    throw error;
  }
}

export function saveBrowserPreference(key: string, value: string) {
  return tryBrowserWrite(() => localStorage.setItem(key, value));
}

// These device settings are shared by both voice pickers. Keep failed writes
// across view remounts without putting account data in a global fallback.
const pendingVoice = new Map<string, string>();
export function readVoiceSetting(key: string) {
  return pendingVoice.get(key) ?? localStorage.getItem(key);
}

export function saveVoiceSetting(key: string, value: string) {
  const saved = saveBrowserPreference(key, value);
  if (saved) pendingVoice.delete(key);
  else pendingVoice.set(key, value);
  return saved;
}

export const temporaryVoiceNotice = 'Voice selection active until reload. Your browser couldn’t save it.';
