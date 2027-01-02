import type { CallReactions } from './callReactions';
import { useRef, useState, useEffect, type RefObject } from 'react';
import { getActiveStorageUserId } from '../../utils/accountStorage';
import { videoSetupError, watchVideoSetup, type VideoPreparation } from './videoSetup';
import { ReplyMeter, type ReplyAudio } from './replyAudio';
import type { startVideo } from './liveVideo';
import type { AvatarClock } from './avatarClock';
import { watchDelay, playbackDelay, readAutoSync } from './voiceDelaySetting';

type Session = ReturnType<typeof startVideo>;

// Mounting a video window is the explicit request. There is no second
// confirmation or local photo renderer. Never restart on a call status change.
export function useLiveVideo(
  output: RefObject<() => ReplyAudio | undefined>,
  image: string | undefined,
  clock: AvatarClock,
  settle: () => void,
  preparation: VideoPreparation,
  reactions: CallReactions,
) {
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<Session | undefined>(undefined);
  const [photo, setPhoto] = useState<HTMLCanvasElement>();
  const [live, setLive] = useState(false);
  const [playing, play] = useState(false);
  const [failure, warn] = useState('');
  const [progress, setProgress] = useState('');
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
    setProgress('');
    const stopSetup = watchVideoSetup(() => preparation.step, setProgress, message => {
      preparation.clear();
      fail(message);
    });
    function close() {
      stopSetup();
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
      if (!image) return fail('Choose an approved, front-facing primary photo before starting video.');
      meter = new ReplyMeter();
      const owner = getActiveStorageUserId();
      const prepared = preparation.get(image, owner);
      // Retry can reuse the encoded photo. Exclude time spent on the error screen.
      const dialStartedAt = attempt ? performance.now() : preparation.startedAt;
      // Load the worklet while the local portrait checks finish. Do not
      // create a paid session if this browser cannot route the reply.
      const [{ photo, photoReadyAt, frame, startVideo, closeUp }] = await Promise.all([prepared, meter.prepareVideoOutput()]);
      if (signal.aborted || !video.current) return;
      if (owner !== getActiveStorageUserId()) return fail('Your account changed. Start a new call.');
      setPhoto(photo);
      stopSetup();
      setProgress('Connecting video…');
      session.current = startVideo({
        dialStartedAt, photoReadyAt: attempt ? undefined : photoReadyAt,
        photo, frame, closeUp, meter, reactions, owner: owner ?? undefined, video: video.current, output: () => output.current(),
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
      if (!signal.aborted) fail(videoSetupError(error));
    });
    return close;
  }, [clock, output, image, preparation, reactions, settle, attempt]);

  return {
    session, video, photo, live, playing, failure, progress, autoDelay,
    retry() { warn(''); retry(value => value + 1); },
  };
}
