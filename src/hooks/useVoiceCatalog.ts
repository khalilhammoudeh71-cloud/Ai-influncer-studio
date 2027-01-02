import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';

type Catalog<T> = (signal: AbortSignal) => Promise<{ voices: T[] }>;

/** Each mounted editor owns one catalog per provider. A manual refresh supersedes
 * the current request, including a request issued before sign-in or cloning. */
export function useVoiceCatalog<T>(load: Catalog<T>, enabled: boolean, notify = false) {
  const [voices, setVoices] = useState<T[]>([]);
  const [pending, setPending] = useState<AbortController | null>(null);
  const [error, setError] = useState('');
  const current = useRef<AbortController | null>(null);
  const loaded = useRef(false);
  const refresh = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setPending(controller);
    setError('');
    try {
      const data = await load(controller.signal);
      if (controller.signal.aborted) return;
      if (!Array.isArray(data.voices)) throw new Error('Invalid voice catalog.');
      loaded.current = true;
      setVoices(data.voices);
    } catch (failure) {
      if (controller.signal.aborted) return;
      loaded.current = false;
      const message = failure instanceof Error ? failure.message : 'Could not load voices.';
      setError(message);
      if (notify && !message.toLowerCase().includes('sign-in')) toast.error(message);
    } finally {
      if (current.current === controller) current.current = null;
      setPending(active => active === controller ? null : active);
    }
  }, [load, notify]);

  useEffect(() => {
    if (enabled && !loaded.current && !current.current) void refresh();
  }, [enabled, refresh]);
  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
  }, []);
  return { voices, loading: !!pending, error, refresh };
}
