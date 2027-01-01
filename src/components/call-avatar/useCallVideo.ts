import { createCallReactions } from './callReactions';
import { poseCount } from '../../../shared/avatarReaction';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { videoPhotoKey, chosenCallPhoto } from './personaVideoPhoto';
import { accountLocalStorage, getActiveStorageUserId } from '../../utils/accountStorage';
import { prepareCallVideo, videoPreparation } from './videoSetup';
import { callPhoto, type CallFace } from './portraits';

// The call owns the choice, including when the avatar is rendered in the
// transcript bar. Hold Studio playback only while the video route starts.
export function useCallVideo(persona?: CallFace, agent = false) {
  // Fresh tabs do not share the in-call rotation index.
  const [reactions] = useState(() => createCallReactions(undefined, Math.floor(Math.random() * poseCount)));
  useEffect(() => () => reactions.enable(false), [reactions]);
  const [preparation] = useState(() => videoPreparation(prepareCallVideo));
  const source = useRef({ persona, agent });
  source.current = { persona, agent };
  useEffect(() => preparation.clear, [preparation]);
  const [callImage, setCallImage] = useState<string>();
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
      const owner = getActiveStorageUserId();
      let image = callPhoto(persona, agent);
      if (owner && persona && !agent) {
        try {
          image = chosenCallPhoto(persona, accountLocalStorage.getItem(videoPhotoKey(persona.id)), owner);
        } catch { /* Blocked browser storage leaves the current primary in use. */ }
      }
      setCallImage(image);
      if (image) void preparation.get(image, owner);
      let release!: () => void;
      const ready = new Promise<void>(resolve => { release = resolve; });
      pending.current = { ready, release };
    } else {
      setCallImage(undefined);
      preparation.clear();
    }
    setEnabled(video);
  }, [settle, preparation, reactions]);
  const waiting = useCallback(() => pending.current?.ready, []);
  return useMemo(() => ({ enabled, callImage, select, settle, waiting, preparation, reactions }), [enabled, callImage, select, settle, waiting, preparation, reactions]);
}

export type CallVideo = ReturnType<typeof useCallVideo>;
