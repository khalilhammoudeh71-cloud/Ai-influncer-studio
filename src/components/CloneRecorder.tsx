import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';

type Session = { recorder?: MediaRecorder; timer?: number };

const clock = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

export default function CloneRecorder({ singing = false, disabled, onStart, onUse, limit = 120, label = 'Record my voice', onActiveChange }: {
  singing?: boolean;
  disabled: boolean;
  limit?: number;
  label?: string;
  onActiveChange?: (active:boolean) => void;
  onStart: () => void;
  onUse: (file: File) => Promise<boolean>;
}) {
  const [phase, setPhase] = useState<'idle' | 'request' | 'record' | 'stop' | 'review'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [clip, setClip] = useState<{file: File; url: string}>();
  const session = useRef<Session | null>(null);

  useEffect(() => { onActiveChange?.(phase !== 'idle'); }, [phase, onActiveChange]);
  useEffect(() => () => onActiveChange?.(false), [onActiveChange]);
  function release() {
    const current = session.current;
    session.current = null;
    window.clearInterval(current?.timer);
    const recorder = current?.recorder;
    if (recorder?.state === 'recording') recorder.stop();
    recorder?.stream.getTracks().forEach(track => track.stop());
  }
  useEffect(() => () => release(), []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  function reset(message = '') {
    release();
    setClip(undefined);
    setPhase('idle');
    setError(message);
  }
  function stop() {
    const current = session.current;
    if (current?.recorder?.state !== 'recording') return;
    window.clearInterval(current.timer);
    setPhase('stop');
    current.recorder.stop();
  }
  async function start() {
    if (session.current || disabled) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      reset('Microphone recording is unavailable in this browser. Try opening Studio over HTTPS or upload a file.');
      return;
    }
    onStart();
    setError('');
    setClip(undefined);
    setSeconds(0);
    setPhase('request');
    const current: Session = {};
    session.current = current;
    let stream: MediaStream | undefined;
    try {
      // Speech processing can gate sustained singing and flatten dynamics.
      stream = await navigator.mediaDevices.getUserMedia({audio: singing ? {
        echoCancellation:false, noiseSuppression:false, autoGainControl:false,
      } : true});
      if (session.current !== current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = singing ? new MediaRecorder(stream,{audioBitsPerSecond:192000}) : new MediaRecorder(stream);
      current.recorder = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => { if (session.current === current) reset('Recording failed. Try again or upload a file.'); };
      recorder.onstop = () => {
        if (session.current !== current) return;
        release();
        const type = chunks[0]?.type || recorder.mimeType;
        const ext = type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : 'webm';
        const file = new File(chunks, 'Recording-' + Date.now() + '.' + ext, {type});
        if (file.size < 100) return reset('No audio was captured. Check your microphone and try again.');
        setClip({file, url: URL.createObjectURL(file)});
        setPhase('review');
      };
      recorder.start();
      const began = performance.now();
      setPhase('record');
      current.timer = window.setInterval(() => {
        const elapsed = Math.floor((performance.now() - began) / 1000);
        setSeconds(elapsed);
        if (elapsed >= limit) stop();
      }, 250);
    } catch (e) {
      stream?.getTracks().forEach(track => track.stop());
      if (session.current === current) reset(e instanceof DOMException && e.name === 'NotAllowedError'
        ? 'Allow microphone access for this site in your browser settings, then try again.'
        : 'Could not open your microphone. Check your input device and try again.');
    }
  }

  const primary = 'flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E7C477] px-3 py-3 text-sm font-bold text-black disabled:opacity-50';
  return <div className="space-y-2 text-sm">
    {phase === 'idle' && <button id={label === 'Record my voice' ? 'record-clone' : undefined} type="button" className={primary} disabled={disabled} onClick={start}><Mic size={17}/> {label}</button>}
    {phase === 'request' && <p role="status">Allow microphone access to begin.</p>}
    {phase === 'record' && <button type="button" className={primary} onClick={stop}><Square size={14} fill="currentColor"/> Stop recording · {clock(seconds)}{Number.isFinite(limit) && ` / ${clock(limit)}`}</button>}
    {phase === 'stop' && <p role="status">Preparing playback…</p>}
    {clip && <>
      <audio aria-label="Review voice recording" className="w-full" controls src={clip.url}/>
      <button type="button" className={primary} disabled={disabled} onClick={async () => {
        if (await onUse(clip.file)) reset();
      }}>Use recording</button>
    </>}
    {phase !== 'idle' && <div className="flex justify-center gap-5 text-[#E7C477]">
      {clip && <button type="button" className="min-h-11" disabled={disabled} onClick={start}>Record again</button>}
      <button type="button" className="min-h-11" disabled={disabled && !!clip} onClick={() => reset()}>{clip ? 'Discard' : 'Cancel'}</button>
    </div>}
    {error && <p role="alert" className="text-amber-200">{error}</p>}
  </div>;
}
