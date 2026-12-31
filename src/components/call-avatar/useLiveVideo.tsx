import { useRef, useState, useEffect, useCallback, type RefObject } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { ReplyAudio, ReplyMeter } from './replyAudio';
import type { startVideo } from './liveVideo';

type Session = ReturnType<typeof startVideo>;
type Source = { photo: HTMLCanvasElement; meter: ReplyMeter };
type State = 'device' | 'confirm' | 'connecting' | 'live';

export function useLiveVideo(
  output: RefObject<() => ReplyAudio | undefined>,
  videoOnly: boolean,
  restore: () => void,
) {
  const video = useRef<HTMLVideoElement>(null);
  const source = useRef<Source | undefined>(undefined);
  const session = useRef<Session | undefined>(undefined);
  const generation = useRef(0);
  const [enabled, enable] = useState(false);
  const [state, change] = useState<State>('device');
  const [playing, play] = useState(false);
  const [failure, warn] = useState('');
  const live = state === 'live';
  const available = enabled && !!source.current;

  const close = useCallback(() => {
    generation.current++;
    session.current?.close();
    session.current = undefined;
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    async function check() {
      const { getAuthHeaders } = await import('../../services/apiService');
      const response = await fetch('/api/native-voice/avatar/options', {
        headers: await getAuthHeaders(),
        signal: abort.signal,
      });
      if (response.ok && (await response.json()).enabled === true && !abort.signal.aborted) enable(true);
    }
    void check().catch(() => {});
    return () => {
      abort.abort();
      close();
    };
  }, [close]);
  useEffect(() => {
    if (videoOnly && state === 'device' && failure) restore();
  }, [state, failure, videoOnly, restore]);
  const stop = useCallback(
    (message = '') => {
      close();
      warn(message);
      change('device');
      play(false);
    },
    [close],
  );

  async function begin() {
    if (!source.current || !video.current || session.current || state !== 'confirm') return;
    const selected = ++generation.current;
    change('connecting');
    try {
      const { startVideo } = await import('./liveVideo');
      if (selected !== generation.current || !source.current || !video.current) return;
      session.current = startVideo({
        ...source.current,
        video: video.current,
        output: () => output.current(),
        ready: () => change('live'),
        playing: play,
        error: stop,
      });
    } catch {
      if (selected === generation.current) stop('Could not load live video.');
    }
  }
  const label = live ? 'Stop live video' : state === 'connecting' ? 'Cancel connection' : 'Live video';
  return {
    source,
    session,
    video,
    live,
    connecting: state === 'connecting',
    playing,
    stop,
    control: available && (live || !videoOnly) && state !== 'confirm' && !failure && (
      <button
        className="avatar-live"
        type="button"
        title={label}
        aria-label={label}
        aria-pressed={live}
        onClick={() => {
          if (state === 'device') change('confirm');
          else {
            if (videoOnly) restore();
            stop();
          }
        }}
      >
        {state === 'device' ? <Sparkles /> : <X />}
        <span>{label}</span>
      </button>
    ),
    notice: failure ? (
      <div className="avatar-wait avatar-message" role="status">
        {failure}
        <button type="button" onClick={() => warn('')}>
          OK
        </button>
      </div>
    ) : state === 'confirm' ? (
      <div className="avatar-wait avatar-message" role="group" aria-label="Live video">
        <strong>Live video</strong>
        <span>
          LemonSlice and LiveKit process the reference photo and the avatar’s replies. Your microphone stays
          out of the video feed. Provider charges apply.
        </span>
        <button type="button" onClick={begin}>
          Start live video
        </button>
        <button type="button" onClick={() => stop()}>
          Keep on device
        </button>
      </div>
    ) : null,
  };
}
