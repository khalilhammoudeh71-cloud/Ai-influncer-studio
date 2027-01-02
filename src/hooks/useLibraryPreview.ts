import {useCallback, useEffect, useRef, useState} from 'react';
import toast from 'react-hot-toast';

type Preview = {kind: 'saved' | 'provider'; id:string; text?:string; loading:boolean};

// The two library lists share one player. A response from a superseded request
// must never resume audio, including after closing or switching tabs.
export function useLibraryPreview(visible: boolean) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const current = useRef<AbortController | null>(null);
  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setPreview(null);
  }, []);
  useEffect(() => {
    if (visible) return stop;
  }, [visible, stop]);

  async function toggle(item: Omit<Preview,'loading'>, load: (signal: AbortSignal) => Promise<string | undefined>) {
    stop();
    if (!visible || (preview?.kind === item.kind && preview.id === item.id)) return;
    const request = new AbortController();
    current.current = request;
    const {signal} = request;
    setPreview({...item, loading:true});
    const fail = () => {
      if (signal.aborted) return;
      stop();
      toast.error('This voice preview could not be played. Please try again.');
    };
    try {
      const url = await load(signal);
      if (signal.aborted) return;
      if (!url) return fail();
      const audio = new Audio(url);
      signal.addEventListener('abort', () => {
        audio.onerror = audio.onended = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }, {once:true});
      audio.onended = () => { if (!signal.aborted) stop(); };
      audio.onerror = fail;
      await audio.play();
      if (!signal.aborted) setPreview({...item, loading:false});
    } catch { fail(); }
  }

  return {preview, stop, toggle};
}
