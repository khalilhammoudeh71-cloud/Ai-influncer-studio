import { useEffect, useRef, useState } from 'react';
import { AudioLines, CircleCheck, Download, Film, LoaderCircle, RotateCcw, Upload, X } from 'lucide-react';
import { MAX_VOICE_SECONDS, VOICE_TOOL_NAME, type IsolationResult, type SpeakerTrack } from '../../shared/voiceIsolation';
import { api } from '../services/apiService';
import { resolveWorkspaceValueFromStorage } from '../services/workspaceMediaService';
import { accountSessionStorage } from '../utils/accountStorage';
import { DEFAULT_VOICE_MIX, enhanceVoice, type VoiceMix } from '../utils/voiceEnhancer';
import { decodeIsolation, prepareVoiceUpload, readVoiceMedia, type VoiceMedia } from '../utils/voiceMedia';
import type { ExportFormat } from '../utils/voiceExport';
import CloneRecorder from './CloneRecorder';
import VoiceTrackPlayer, { clock, useWav } from './VoiceTrackPlayer';
import './VoiceEnhancer.css';

const operationKey = 'voice-enhance-pending';
type CleanTrack = {audio: AudioBuffer; tracks: SpeakerTrack[]; note?: string};
type Preview = {audio: AudioBuffer; mix: VoiceMix; peak: number};
const start = {time:0};
const message = (err:unknown) => err instanceof Error ? err.message : 'Could not process this recording.';

export default function VoiceEnhancer({embedded = false}: {embedded?: boolean}) {
  const [source, setSource] = useState<VoiceMedia>();
  const [clean, setClean] = useState<CleanTrack>();
  const [mix, setMix] = useState(DEFAULT_VOICE_MIX);
  const [preview, setPreview] = useState<Preview>();
  const [format, setFormat] = useState<ExportFormat>('wav');
  const [original, setOriginal] = useState(true);
  const [cue, setCue] = useState(start);
  const [detect, setDetect] = useState(true);
  const [recording, setRecording] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [pending, setPending] = useState(() => accountSessionStorage.getItem(operationKey));
  const [configured, setConfigured] = useState<boolean>();
  const mounted = useRef(false);
  const lock = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const before = useWav(source?.original);
  const after = useWav(preview?.audio);
  const track = original && source ? source.original : preview?.audio;
  const ready = preview && preview.mix === mix && !!after;
  const filename = source?.file.name.replace(/\.[^/.]+$/, '') || 'Voice';

  useEffect(() => {
    mounted.current = true;
    api.getConfigStatus().then(settings => {
      if (mounted.current) setConfigured(!!settings.elevenlabs);
    }).catch(() => {});
    return () => { mounted.current = false; };
  }, []);

  // Only the two provider passes cost credits. Re-mix locally from the same
  // isolated recording, never from an already processed preview.
  useEffect(() => {
    if (!clean) return;
    const timer = window.setTimeout(() => {
      const {audio, tracks} = clean;
      const output = enhanceVoice(audio.getChannelData(0), audio.sampleRate, tracks, mix);
      const rendered = new AudioBuffer({length:audio.length, numberOfChannels:1, sampleRate:audio.sampleRate});
      rendered.copyToChannel(output.samples, 0);
      setPreview({audio:rendered, mix, peak:output.peak});
    }, 110);
    return () => window.clearTimeout(timer);
  }, [clean, mix]);

  function remember(id: string | null) {
    setPending(id);
    if (id) accountSessionStorage.setItem(operationKey, id);
    else accountSessionStorage.removeItem(operationKey);
  }
  function reset() {
    setSource(undefined); setClean(undefined); setPreview(undefined); setOriginal(true);
    setMix(DEFAULT_VOICE_MIX); setCue(start); setError(''); remember(null);
  }
  async function load(file: File) {
    if (lock.current) return false;
    lock.current = true;
    setBusy('Reading audio track…'); setError('');
    try {
      const media = await readVoiceMedia(file);
      if (!mounted.current) return false;
      setSource(media);
      return true;
    } catch (err) {
      if (mounted.current) setError(message(err));
      return false;
    } finally {
      lock.current = false;
      if (mounted.current) setBusy('');
    }
  }
  async function isolate(check = false) {
    if (lock.current || (!check && (!source || pending)) || (check && !pending)) return;
    lock.current = true;
    setError('');
    try {
      let result: IsolationResult;
      if (check) {
        setBusy('Checking the previous operation…');
        result = await api.voice.elevenLabsToolStatus(pending!);
      } else {
        setBusy('Preparing audio…');
        const audio = await prepareVoiceUpload(source!.original);
        if (!mounted.current) return;
        const operationId = crypto.randomUUID();
        remember(operationId);
        setBusy(detect ? 'Removing noise and identifying speakers…' : 'Removing background noise…');
        result = await api.voice.runElevenLabsTool({action:'enhance', operationId, audio:[audio], detectSpeakers:detect});
      }
      if (!mounted.current) return;
      if (result.status === 'failed') remember(null);
      if (result.status !== 'ready' || !result.audioUrl) {
        throw new Error(result.message || 'The recording is still processing. Check again in a moment.');
      }
      setBusy('Balancing speech and controlling peaks…');
      const audio = await decodeIsolation(await resolveWorkspaceValueFromStorage(result.audioUrl), source?.original);
      if (!mounted.current) return;
      const tracks = result.speakers ?? [];
      setClean({audio, tracks, note:result.message});
      setMix({...DEFAULT_VOICE_MIX, speaker:tracks.length ? 0 : -1});
      setOriginal(false);
      setCue({time:Math.max(0, (tracks[0]?.ranges[0]?.start ?? 0) - 0.2)});
      remember(null);
    } catch (err) {
      if (mounted.current) setError(message(err));
    } finally {
      lock.current = false;
      if (mounted.current) setBusy('');
    }
  }
  async function download() {
    if (lock.current || !ready || format === 'wav') return;
    lock.current = true;
    const action = 'Encoding ' + format.toUpperCase();
    setError(''); setBusy(action + '…');
    try {
      const {exportVoice} = await import('../utils/voiceExport');
      const result = await exportVoice(format, preview.audio, source?.video ? source.file : undefined, fraction => {
        if (mounted.current) setBusy(action + ' · ' + Math.min(99, Math.round(fraction * 100)) + '%');
      });
      if (!mounted.current) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(result);
      link.download = filename + '-enhanced.' + format;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      if (mounted.current) setError('Could not encode ' + format.toUpperCase() + ' in this browser. Try Chrome or download the enhanced WAV.');
    } finally {
      lock.current = false;
      if (mounted.current) setBusy('');
    }
  }
  function update(change: Partial<VoiceMix>) {
    if (change.speaker !== undefined && change.speaker !== mix.speaker) {
      const first = clean?.tracks[change.speaker]?.ranges[0];
      setCue({time:Math.max(0, (first?.start ?? 0) - 0.2)});
    }
    setOriginal(false);
    setMix(current => ({...current, ...change}));
  }
  return <section className="voice-enhancer" aria-label={VOICE_TOOL_NAME} aria-busy={!!busy}>
    {embedded && <h3 className="font-semibold">{VOICE_TOOL_NAME}</h3>}
    {!source && !clean && !pending && <>
      <input hidden ref={input} type="file" accept="audio/*,video/*,.m4a,.wav,.mp3,.flac,.mp4,.mov,.mkv,.webm"
        aria-label="Audio or video file" disabled={!!busy || recording} onChange={event => {
          const file = event.target.files?.[0];
          if (file) void load(file);
          event.target.value = '';
        }}/>
      <button className="vi-drop" data-active={drag} type="button" disabled={!!busy || recording}
        onClick={() => input.current?.click()} onDragOver={e => {e.preventDefault(); setDrag(true);}}
        onDragLeave={() => setDrag(false)} onDrop={e => {
          e.preventDefault(); setDrag(false);
          if (!busy && !recording && e.dataTransfer.files.length === 1) void load(e.dataTransfer.files[0]);
          else if (!busy && !recording) setError('Drop one audio or video file at a time.');
        }}>
        <span className="vi-icon"><Upload size={24}/></span>
        <strong>Choose audio or video</strong>
        <span>Drop a file here or browse your device</span>
        <small>MP3, WAV, M4A, MP4, MOV, WebM and more · 5 sec to 10 min</small>
      </button>
      <div className="vi-recorder"><CloneRecorder label="Record audio" limit={MAX_VOICE_SECONDS} disabled={!!busy}
        onActiveChange={setRecording} onStart={() => setError('')} onUse={load}/></div>
    </>}
    {(source || clean) && <div className="vi-line">
      <span className="vi-icon">{source?.video ? <Film size={20}/> : <AudioLines size={20}/>}</span>
      <div className="vi-name"><strong>{source?.file.name || 'Recovered recording'}</strong>
        <small>{clock((source?.original || clean!.audio).duration)} · {source?.video ? 'Video soundtrack' : 'Audio'}{clean && ' · Cleaned'}</small>
      </div>
      {!pending && <button type="button" className="vi-close" aria-label="Remove recording" disabled={!!busy} onClick={reset}><X size={18}/></button>}
    </div>}
    {clean && source && <div className="vi-toggle" role="group" aria-label="Compare audio">
      <button type="button" aria-pressed={original} onClick={() => setOriginal(true)}>Original</button>
      <button type="button" aria-pressed={!original} disabled={!preview} onClick={() => setOriginal(false)}>Enhanced</button>
    </div>}
    {track && <VoiceTrackPlayer buffer={track} url={original && source ? before : after} cue={cue}/>}
    {!clean && !pending && <>
      <label className="vi-check"><input type="checkbox" checked={detect} disabled={!!busy} onChange={e => setDetect(e.target.checked)}/>
        <span><strong>Focus on the main speaker</strong>
          <small>{detect ? 'Starts with the longest-speaking voice. You can switch speakers after cleanup.' : 'Keep all voices and reduce background noise.'}</small>
        </span>
      </label>
      <p>Only the audio track goes to ElevenLabs. Isolation{detect && ' and speaker detection'} use provider credits. Adjustments and downloads are free.</p>
      <button type="button" className="vi-primary" onClick={() => void isolate()} disabled={!source || !!busy || configured === false}>
        <AudioLines size={19}/> Isolate and enhance
      </button>
      {configured === false && <p role="alert">Connect ElevenLabs in Settings to enable voice isolation.</p>}
    </>}
    {clean && <>
      {clean.note && <p role="status">{clean.note}</p>}
      {clean.tracks.length > 0 && <fieldset className="vi-speakers" disabled={!!busy}>
        <legend>Keep in the recording</legend>
        <div>
          {clean.tracks.map((speaker, i) => <button type="button" key={i} aria-pressed={mix.speaker === i}
            onClick={() => update({speaker:i})}>{mix.speaker === i && <CircleCheck size={15}/>}
            Speaker {i+1} · {clock(speaker.seconds)}{i === 0 && ' · Main'}</button>)}
          <button type="button" aria-pressed={mix.speaker === -1} onClick={() => update({speaker:-1})}>All voices</button>
        </div>
        <p>Switch speakers to hear their first line. Voices talking at the same time may still overlap.</p>
      </fieldset>}
      <fieldset className="vi-controls" disabled={!!busy}>
        <div className="vi-line"><strong>Enhancement</strong>
          <button type="button" className="vi-reset" onClick={() => update({strength:DEFAULT_VOICE_MIX.strength, gainDb:0})}><RotateCcw size={14}/> Reset</button>
        </div>
        <label><span>Clarity and leveling</span><output>{mix.strength}%</output>
          <input type="range" min="0" max="100" step="1" value={mix.strength} aria-label="Clarity and leveling" onChange={e => update({strength:e.target.valueAsNumber})}/>
        </label>
        <label><span>Volume</span><output>{mix.gainDb > 0 ? '+' : ''}{mix.gainDb} dB</output>
          <input type="range" min="-12" max="6" step="0.5" value={mix.gainDb} aria-label="Volume" onChange={e => update({gainDb:e.target.valueAsNumber})}/>
        </label>
        <p>{!ready ? 'Updating audio…' : preview.peak < 0.0001 ? 'No audible speech in this selection. Try All voices.' :
          'Peak ' + (20 * Math.log10(preview.peak)).toFixed(1) + ' dBFS · Peak protection on'}</p>
      </fieldset>
      <fieldset className="vi-formats" disabled={!!busy}>
        <legend>Export format</legend>
        <div>{(['wav','mp3','m4a','mp4'] as const).map(value =>
          <button key={value} type="button" aria-pressed={format === value} onClick={() => {setFormat(value); setError('');}}>
            {value.toUpperCase()}
          </button>
        )}</div>
        <p>{format === 'wav' ? 'Uncompressed audio · 16-bit PCM' : format === 'mp3' ? 'MP3 audio · 160 kbps'
          : format === 'm4a' ? 'AAC audio · 160 kbps' : source?.video ? 'Original picture with your enhanced soundtrack' : 'Animated waveform with your enhanced soundtrack'}</p>
      </fieldset>
      {ready && !busy && format === 'wav'
        ? <a className="vi-primary" href={after} download={filename + '-enhanced.wav'}><Download size={18}/> Download WAV</a>
        : <button type="button" className="vi-primary" disabled={!ready || !!busy || format === 'wav'} onClick={() => void download()}>
          <Download size={18}/> Download {format.toUpperCase()}</button>}
    </>}
    {busy && <p role="status" className="vi-progress"><LoaderCircle className="animate-spin" size={16}/>{busy}</p>}
    {error && <p role="alert">{error}</p>}
    {pending && !busy && <div className="vi-pending">
      <p>Check the previous operation before submitting again to avoid a second charge.</p>
      <button type="button" onClick={() => void isolate(true)}>Check result</button>
      <button type="button" onClick={() => remember(null)}>Dismiss</button>
    </div>}
  </section>;
}
