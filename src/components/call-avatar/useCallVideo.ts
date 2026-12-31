import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// The call owns the choice, including when the avatar is rendered in the
// transcript bar. Hold Studio playback only while the video route starts.
export function useCallVideo() {
  const [enabled, setEnabled] = useState(false);
  const pending = useRef<{ ready: Promise<void>; release: () => void } | undefined>(undefined);
  const settle = useCallback(() => {
    pending.current?.release();
    pending.current = undefined;
  }, []);
  useEffect(() => settle, [settle]);
  const select = useCallback((video: boolean) => {
    settle();
    if (video) {
      let release!: () => void;
      const ready = new Promise<void>(resolve => { release = resolve; });
      pending.current = { ready, release };
    }
    setEnabled(video);
  }, [settle]);
  const waiting = useCallback(() => pending.current?.ready, []);
  return useMemo(() => ({ enabled, select, settle, waiting }), [enabled, select, settle, waiting]);
}

export type CallVideo = ReturnType<typeof useCallVideo>;
