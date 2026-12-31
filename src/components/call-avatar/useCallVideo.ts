import { createCallReactions } from './callReactions';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getActiveStorageUserId } from '../../utils/accountStorage';
import { prepareCallVideo, videoPreparation } from './videoSetup';
import { callPhoto, type CallFace } from './portraits';

// The call owns the choice, including when the avatar is rendered in the
// transcript bar. Hold Studio playback only while the video route starts.
export function useCallVideo(persona?: CallFace, agent = false) {
  const [reactions] = useState(() => createCallReactions());
  useEffect(() => () => reactions.enable(false), [reactions]);
  const [preparation] = useState(() => videoPreparation(prepareCallVideo));
  const source = useRef({ persona, agent });
  source.current = { persona, agent };
  useEffect(() => preparation.clear, [preparation]);
  const [enabled, setEnabled] = useState(false);
  const pending = useRef<{ ready: Promise<void>; release: () => void } | undefined>(undefined);
  const settle = useCallback(() => {
    pending.current?.release();
    pending.current = undefined;
  }, []);
  useEffect(() => settle, [settle]);
  const select = useCallback((video: boolean) => {
    settle();
    reactions.enable(video);
    if (video) {
      const { persona, agent } = source.current;
      const image = callPhoto(persona, agent);
      if (image) void preparation.get(image, getActiveStorageUserId());
      let release!: () => void;
      const ready = new Promise<void>(resolve => { release = resolve; });
      pending.current = { ready, release };
    } else preparation.clear();
    setEnabled(video);
  }, [settle, preparation, reactions]);
  const waiting = useCallback(() => pending.current?.ready, []);
  return useMemo(() => ({ enabled, select, settle, waiting, preparation, reactions }), [enabled, select, settle, waiting, preparation, reactions]);
}

export type CallVideo = ReturnType<typeof useCallVideo>;
