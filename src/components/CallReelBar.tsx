import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { ChatCall } from './ActiveCallButton';
import { ReelCapture, passRecording } from '../utils/reelCapture';
import { Clapperboard, Circle, Square } from 'lucide-react';

type Props = {
  direct: ChatCall | null;
  studio: boolean;
  avatar?: React.ReactNode;
  persona: string;
  muted: boolean;
  hasTranscript: boolean;
  capture: MutableRefObject<ReelCapture | null>;
  mic: MutableRefObject<MediaStream | null>;
  player: MutableRefObject<HTMLAudioElement | null>;
  sources: MutableRefObject<Set<AudioBufferSourceNode>>;
  open: () => void;
};
export function CallReelBar({
  direct,
  avatar,
  studio,
  persona,
  muted,
  hasTranscript,
  capture,
  mic,
  player,
  sources,
  open,
}: Props) {
  const active = studio || !!direct;
  const [asking, ask] = useState(false);
  const [mode, setMode] = useState<'idle' | 'opening' | 'recording'>('idle');
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState('');
  const [notice, warn] = useState('');
  const [elapsed, tick] = useState(0);
  const [dismissed, hide] = useState(true);
  const wasActive = useRef(false);
  const off = direct ? !!direct.muted : muted;
  function stop() {
    const current = capture.current;
    capture.current = null;
    setMode('idle');
    ask(false);
    if (!current) return;
    const clip = current.finish(true);
    if (clip) {
      setFile(clip);
      if (clip.size < 44 + 5 * 24000 * 2)
        warn('Under 5 seconds. Download this clip or discard it to use the transcript.');
    } else warn('No audible recording was captured. You can use the transcript.');
  }
  useEffect(
    () => () => {
      capture.current?.finish(false);
      capture.current = null;
    },
    [capture]
  );
  useEffect(() => {
    if (active) hide(false);
    else if (wasActive.current) stop();
    wasActive.current = active;
  }, [active]);
  useEffect(() => {
    capture.current?.mute(off);
  }, [off, capture]);
  useEffect(() => {
    if (mode !== 'recording') return;
    const start = Date.now();
    tick(0);
    const timer = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - start) / 1000);
      tick(seconds);
      if (seconds >= 600) stop();
    }, 500);
    return () => clearInterval(timer);
  }, [mode]);
  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const href = URL.createObjectURL(file);
    setUrl(href);
    return () => URL.revokeObjectURL(href);
  }, [file]);
  async function record() {
    if (capture.current) return;
    ask(false);
    warn('');
    setMode('opening');
    let tap: ReelCapture | undefined;
    try {
      const stream = direct?.remoteAudio?.();
      if (direct && !stream)
        throw Error('Wait for the first reply before recording. The call audio is not connected yet.');
      tap = capture.current = new ReelCapture(stop, warn);
      tap.mute(off);
      await tap.start(mic.current, stream);
      if (capture.current !== tap) return;
      if (studio) {
        if (player.current && !player.current.paused) tap.player(player.current);
        for (const source of sources.current) tap.pcm(source);
      }
      setMode('recording');
    } catch (error) {
      if (tap && capture.current !== tap) return;
      capture.current?.finish(false);
      capture.current = null;
      setMode('idle');
      warn(error instanceof Error ? error.message : 'Recording unavailable.');
    }
  }
  if (!active && !file && !notice && (dismissed || !hasTranscript)) return null;
  const link = 'inline-flex items-center gap-1 text-[#e7c477] font-semibold min-h-9 px-1';
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 border-b border-white/10 bg-white/[.025] px-3 py-1 text-xs text-zinc-300">
      {active && (direct?.avatar || avatar)}
      {notice && <span role="status">{notice}</span>}
      {file ? (
        <>
          {url && (
            <a href={url} download="Studio call.wav" className={link}>
              Download recording
            </a>
          )}
          <button
            onClick={() => {
              setFile(undefined);
              warn('');
            }}
          >
            Discard recording
          </button>
          {active ? (
            <span>End the call to edit</span>
          ) : (
            file.size >= 44 + 5 * 24000 * 2 && (
              <button
                className={link}
                onClick={() => {
                  passRecording(file, persona);
                  open();
                }}
              >
                <Clapperboard size={15} />
                Turn into video
              </button>
            )
          )}
        </>
      ) : active && !studio && !direct?.remoteAudio ? null : active ? (
        mode !== 'idle' ? (
          <>
            <span role="status" className="inline-flex gap-2 items-center">
              <Circle size={10} className="text-rose-400" fill="currentColor" />
              {mode === 'opening'
                ? 'Preparing…'
                : 'Recording · ' + Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0')}
              {off ? ' · Mic muted' : ''}
            </span>
            <button className={link} onClick={stop}>
              <Square size={13} />
              Stop recording
            </button>
          </>
        ) : asking ? (
          <>
            <span>
              Record both voices for 5 seconds to 10 minutes with permission. Download before leaving this
              tab.
            </span>
            <button className={link} onClick={record}>
              Start recording
            </button>
            <button onClick={() => ask(false)}>Cancel</button>
          </>
        ) : (
          <button className={link} onClick={() => ask(true)}>
            <Circle size={12} />
            Record for a reel
          </button>
        )
      ) : (
        <>
          <span>Saved call transcript</span>
          <button className={link} onClick={open}>
            <Clapperboard size={15} />
            Turn into video
          </button>
          <button
            onClick={() => {
              hide(true);
              warn('');
            }}
          >
            Dismiss
          </button>
        </>
      )}
    </div>
  );
}
