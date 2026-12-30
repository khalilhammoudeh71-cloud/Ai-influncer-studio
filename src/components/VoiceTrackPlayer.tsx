import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { audioBufferToWavBlob } from '../utils/audioUtils';

export function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

export function useWav(buffer?: AudioBuffer) {
  const [source, setSource] = useState<{url: string; buffer: AudioBuffer}>();
  useEffect(() => {
    if (!buffer) { setSource(undefined); return; }
    const url = URL.createObjectURL(audioBufferToWavBlob(buffer));
    setSource({url, buffer});
    return () => URL.revokeObjectURL(url);
  }, [buffer]);
  return source?.buffer === buffer ? source?.url : undefined;
}

export default function VoiceTrackPlayer({buffer, url, cue}: {
  buffer: AudioBuffer; url?: string; cue: {time: number};
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const position = useRef(0);
  const resume = useRef(false);
  const bars = useMemo(() => {
    const data = buffer.getChannelData(0);
    const count = 150, width = data.length / count;
    return Array.from({length:count}, (_, i) => {
      let peak = 0;
      for (let j = Math.floor(i * width); j < (i+1) * width; j += Math.max(1, Math.floor(width / 512))) {
        peak = Math.max(peak, Math.abs(data[j] ?? 0));
      }
      return Math.max(2, Math.round(Math.sqrt(peak) * 100));
    });
  }, [buffer]);

  useEffect(() => { position.current = cue.time; }, [cue]);
  useEffect(() => {
    const audio = player.current!;
    if (!url) return;
    setError(false);
    audio.src = url;
    audio.currentTime = position.current;
    setTime(position.current);
    if (resume.current) void audio.play().catch(() => setPlaying(false));
    return () => {
      resume.current = !audio.paused;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
  }, [url, cue]);

  return <div className="vi-player">
    <audio ref={player} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onTimeUpdate={e => {
        if (!e.currentTarget.getAttribute('src') || e.currentTarget.readyState === 0) return;
        position.current = e.currentTarget.currentTime;
        setTime(position.current);
      }} />
    <button type="button" disabled={!url} aria-label={playing ? 'Pause audio' : 'Play audio'} className="vi-play"
      onClick={() => {
        const audio = player.current!;
        if (audio.paused) void audio.play().catch(() => setError(true));
        else audio.pause();
      }}>{playing ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}</button>
    <div className="vi-wave">
      <svg viewBox="0 0 450 100" preserveAspectRatio="none" aria-hidden="true">
        {bars.map((height, i) => <rect key={i} x={3*i} y={(100-height)/2} width="2.25" height={height}
          rx="0.75" fill={i < time / buffer.duration * bars.length ? '#e7c477' : '#949bac'}/>)}
      </svg>
      <input type="range" min="0" max={buffer.duration} step="0.01" value={time} aria-label="Seek audio"
        aria-valuetext={clock(time) + ' of ' + clock(buffer.duration)} disabled={!url}
        onChange={e => {
          position.current = e.currentTarget.valueAsNumber;
          player.current!.currentTime = position.current;
          setTime(position.current);
        }}/>
    </div>
    <span>{clock(time)} / {clock(buffer.duration)}</span>
    {error && <p role="alert">Playback unavailable. Try downloading the WAV.</p>}
  </div>;
}
