import { useRef, useState, useEffect, type RefObject } from 'react';
import { ReplyMeter, type ReplyAudio } from './replyAudio';
import type { startVideo } from './liveVideo';
import type { AvatarClock } from './avatarClock';
import { watchDelay, playbackDelay, readAutoSync, saveAutoSync } from './voiceDelaySetting';

type Session = ReturnType<typeof startVideo>;

// Mounting a video window is the explicit request. There is no second
// confirmation or local photo renderer. Never restart on a call status change.
export function useLiveVideo(
  output: RefObject<() => ReplyAudio | undefined>,
  image: string | undefined,
  clock: AvatarClock,
  settle: () => void,
  setAspect: (value: number) => void,
) {
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<Session | undefined>(undefined);
  const [live, setLive] = useState(false);
  const [playing, play] = useState(false);
  const [failure, warn] = useState('');
  const [attempt, retry] = useState(0);
  const [autoDelay, setAutoDelay] = useState<number>();
  const automatic = autoDelay !== undefined;
  useEffect(() => {
    const call = session.current, player = video.current;
    if (!live || !call || !player) return;
    if (!automatic) return watchDelay(() => {
      if (readAutoSync()) setAutoDelay(playbackDelay());
    });
    let active = true;
    let finish: (() => void) | undefined;
    const unwatch = watchDelay(() => {
      if (readAutoSync()) return;
      active = false;
      finish?.();
      setAutoDelay(undefined);
    });
    void import('./autoSync').then(({ followSpeech }) => {
      if (active) finish = followSpeech(player, call, ms => { if (active) setAutoDelay(ms); });
    }).catch(() => { if (active) setAutoDelay(undefined); });
    return () => { active = false; unwatch(); finish?.(); };
  }, [live, automatic]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let meter: ReplyMeter | undefined;
    const timeout = window.setTimeout(() => fail('Video setup timed out.'), 15000);
    function close() {
      window.clearTimeout(timeout);
      controller.abort();
      clock.stop();
      session.current?.close();
      session.current = undefined;
      meter?.close();
    }
    function fail(message: string) {
      if (signal.aborted) return;
      close();
      setLive(false);
      play(false);
      warn(message);
      settle();
    }
    async function start() {
      if (!image) return fail('Add a front-facing reference before starting video.');
      meter = new ReplyMeter();
      const { getAuthHeaders } = await import('../../services/apiService');
      const response = await fetch('/api/native-voice/avatar/options', {
        headers: await getAuthHeaders(), signal,
      });
      if (!response.ok || (await response.json()).enabled !== true)
        return fail('Live video is unavailable for this account.');
      signal.throwIfAborted();
      const [{ readPortrait }, { startVideo }] = await Promise.all([import('./portrait'), import('./liveVideo')]);
      signal.throwIfAborted();
      const reference = await readPortrait(image, signal);
      if (signal.aborted || !video.current) return;
      setAspect(reference.image.width / reference.image.height);
      window.clearTimeout(timeout);
      session.current = startVideo({
        photo: reference.image, meter, video: video.current, output: () => output.current(),
        ready() {
          if (signal.aborted) return;
          setAutoDelay(readAutoSync() ? session.current?.delay() : undefined);
          setLive(true);
          // The audio route is attached and two frames have been presented.
          settle();
        },
        playing: play,
        error: fail,
      });
      clock.start(() => {
        if (signal.aborted) return;
        try {
          const reply = output.current();
          session.current?.sync(reply);
          if (!signal.aborted) meter?.follow(reply);
        } catch {
          fail('Couldn’t follow the call audio in this browser.');
        }
      });
    }
    void start().catch(error => {
      if (!signal.aborted) fail(error instanceof Error ? error.message : 'Couldn’t start video.');
    });
    return close;
  }, [clock, output, image, setAspect, settle, attempt]);

  return {
    session, video, live, playing, failure, autoDelay,
    retry() { warn(''); retry(value => value + 1); },
    toggleAuto() {
      const enable = !readAutoSync();
      saveAutoSync(enable);
      setAutoDelay(enable ? session.current?.delay() : undefined);
    },
  };
}
