import { strFromU8, strToU8, unzlibSync, zlibSync } from 'fflate';

// Compress only the local copy. Workspace sync still expects plain JSON so it
// can persist media, compare versions and hydrate older clients.
const prefix = 'studio-chat-z1:';
const minimum = 4096;
function chatKey(key: string) {
  return key.startsWith('chat_history_') || key.startsWith('chat_archive_');
}

function compact(value: string) {
  if (value.length < minimum || !value.startsWith('[')) return value;
  const compressed = zlibSync(strToU8(value), {level:1});
  const encoded = prefix + btoa(strFromU8(compressed, true));
  return encoded.length < value.length ? encoded : value;
}

export function readCache(key: string) {
  const raw = localStorage.getItem(key);
  if (!chatKey(key) || !raw?.startsWith(prefix)) return raw;
  return strFromU8(unzlibSync(strToU8(atob(raw.slice(prefix.length)),true)));
}

function full(error: unknown) {
  return error instanceof Error && error.name === 'QuotaExceededError';
}

export function writeCache(key: string, value: string, ownerSuffix: string) {
  if (!chatKey(key)) return localStorage.setItem(key,value);
  const stored = compact(value);
  try {
    localStorage.setItem(key,stored);
    return;
  } catch (error) {
    if (!full(error)) throw error;
    // Older archives were saved as uncompressed JSON. Reclaim space in place
    // without evicting messages, touching other accounts or re-uploading data.
    for (let i = 0; i < localStorage.length; i++) {
      const oldKey = localStorage.key(i);
      if (!oldKey || oldKey === key || !oldKey.endsWith(ownerSuffix) || !chatKey(oldKey)) continue;
      const raw = localStorage.getItem(oldKey);
      if (!raw) continue;
      const smaller = compact(raw);
      if (smaller === raw || localStorage.getItem(oldKey) !== raw) continue;
      try {
        localStorage.setItem(oldKey, smaller);
        localStorage.setItem(key,stored);
        return;
      } catch (retry) {
        if (!full(retry)) throw retry;
      }
    }
    throw error;
  }
}
