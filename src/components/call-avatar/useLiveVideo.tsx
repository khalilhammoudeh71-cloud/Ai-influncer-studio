import { useRef, useState, useEffect, useCallback, type RefObject } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { ReplyAudio, ReplyMeter } from './replyAudio';
import type { startVideo } from './liveVideo';
import { watchDelay, readDelay, readAutoSync, saveAutoSync } from './voiceDelaySetting';

type Session = ReturnType<typeof startVideo>;
type Source = { photo: HTMLCanvasElement; meter: ReplyMeter };
type State = 'checking' | 'device' | 'confirm' | 'connecting' | 'live';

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
  const [state, change] = useState<State>('checking');
  const [playing, play] = useState(false);
  const [failure, warn] = useState('');
  const live = state === 'live';
  const [autoDelay, setAutoDelay] = useState<number>();
  const automatic = autoDelay !== undefined;
  useEffect(() => {
    const call = session.current, player = video.current;
    if (!live || !call || !player) return;
    if (!automatic) return watchDelay(() => {
      if (readAutoSync()) setAutoDelay(readDelay());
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
  const available = enabled && !!source.current;

  const close = useCallback(() => {
    generation.current++;
    session.current?.close();
    session.current = undefined;
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      abort.abort();
      change('confirm');
    }, 6000);
    async function check() {
      const { getAuthHeaders } = await import('../../services/apiService');
      const response = await fetch('/api/native-voice/avatar/options', {
        headers: await getAuthHeaders(),
        signal: abort.signal,
      });
      if (response.ok && (await response.json()).enabled === true && !abort.signal.aborted) enable(true);
    }
    void check().catch(() => {}).finally(() => {
      clearTimeout(timer);
      if (!abort.signal.aborted) change('confirm');
    });
    return () => {
      clearTimeout(timer);
      abort.abort();
      close();
    };
  }, [close]);
  useEffect(() => {
    if (videoOnly && state === 'confirm' && failure) restore();
  }, [state, failure, videoOnly, restore]);
  const stop = useCallback(
    (message = '') => {
      close();
      warn(message);
      change('confirm');
      play(false);
    },
    [close],
  );

  async function begin() {
    if (!enabled || !source.current || !video.current || session.current || state !== 'confirm') return;
    const selected = ++generation.current;
    change('connecting');
    try {
      const { startVideo } = await import('./liveVideo');
      if (selected !== generation.current || !source.current || !video.current) return;
      session.current = startVideo({
        ...source.current,
        video: video.current,
        output: () => output.current(),
        ready: () => {
          setAutoDelay(readAutoSync() ? session.current?.delay() : undefined);
          change('live');
        },
        playing: play,
        error: message => stop(message + ' Your voice call is still open.'),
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
    device: state === 'device',
    autoDelay,
    toggleAuto() {
      saveAutoSync(!automatic);
      setAutoDelay(automatic ? undefined : session.current?.delay());
    },
    connecting: state === 'connecting',
    playing,
    stop,
    control: available && (live || !videoOnly) && state !== 'checking' && state !== 'confirm' && !failure && (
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
    ) : state === 'checking' || state === 'connecting' ? (
      <div className="avatar-wait avatar-message" role="status">
        {state === 'checking' ? 'Checking live video…' : 'Connecting to live video…'}
      </div>
    ) : state === 'confirm' ? (
      <div className="avatar-wait avatar-message avatar-choice" role="group" aria-label="Choose avatar mode">
        <strong>Choose avatar mode</strong>
        {enabled ? (
          <>
            <button className="avatar-start-live" type="button" onClick={begin}>
              <Sparkles size={15} aria-hidden /> Start live video
            </button>
            <span>Full facial motion. LemonSlice and LiveKit process the photo and spoken replies. Uses paid minutes.</span>
          </>
        ) : <span role="status">Live video is unavailable. Close and reopen the avatar to try again.</span>}
        <button type="button" onClick={() => change('device')}>Use photo animation</button>
        <span>Simpler motion on this device. No video minutes used.</span>
      </div>
    ) : null,
  };
}
