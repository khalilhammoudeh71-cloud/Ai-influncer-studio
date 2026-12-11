import { useEffect, useState } from 'react';
import { api } from './apiService';
import { accountLocalStorage } from '../utils/accountStorage';
import { parseLegacyLibrary, type SavedLibraryImage } from '../utils/studioLibrary';

export const STUDIO_LIBRARY_CHANGE = 'studio-library-changed';
const CACHE_KEY = 'ai_influencer_gallery';

export function useStudioLibraryRecords(enabled = true) {
  const [records, setRecords] = useState<SavedLibraryImage[]>([]);
  const [legacy, setLegacy] = useState(() => parseLegacyLibrary(accountLocalStorage.getItem(CACHE_KEY)));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(enabled);
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let generation = 0;
    const refreshCache = () => setLegacy(parseLegacyLibrary(accountLocalStorage.getItem(CACHE_KEY)));
    const refresh = async () => {
      const turn = ++generation;
      refreshCache();
      setLoading(true);
      try {
        const next = await api.library.list();
        if (!disposed && turn === generation) { setRecords(next); setError(''); }
      } catch {
        if (!disposed && turn === generation) setError('Could not refresh the Library. Showing available images.');
      } finally {
        if (!disposed && turn === generation) setLoading(false);
      }
    };
    const onSync = (event: Event) => {
      const key = (event as CustomEvent<{key?: string}>).detail?.key;
      if (!key || key === CACHE_KEY) refreshCache();
    };
    void refresh();
    window.addEventListener(STUDIO_LIBRARY_CHANGE, refresh);
    window.addEventListener('workspace-sync-status', onSync);
    return () => {
      disposed = true;
      window.removeEventListener(STUDIO_LIBRARY_CHANGE, refresh);
      window.removeEventListener('workspace-sync-status', onSync);
    };
  }, [enabled]);
  return { records, legacy, error, loading };
}
