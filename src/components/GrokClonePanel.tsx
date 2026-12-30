import CloneRecorder from './CloneRecorder';
import { useEffect, useRef, useState } from 'react';
import { GROK_VOICE_CONSOLE } from '../../shared/grokVoice';
import type { CloneResult } from '../../shared/personaVoiceLifecycle';
import { api } from '../services/apiService';
import { getActiveStorageUserId } from '../utils/accountStorage';
import { cropVoiceReference, readCloneSampleFile } from '../utils/audioUtils';

export type GrokChoice = { id: string; name: string };
type Props = { onReady: (voice: GrokChoice) => void; disabled?: boolean; selected?: string };

export function GrokLibrary({ onReady, disabled, selected }: Props) {
  const [voices, setVoices] = useState<GrokChoice[]>([]);
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState('');
  useEffect(() => {
    let live = true;
    const account = getActiveStorageUserId();
    setStatus('Loading saved voices…');
    api.voice.savedGrokClones().then(({voices}) => {
      if (!live || account !== getActiveStorageUserId()) return;
      setVoices(voices);
      setStatus(voices.length ? '' : 'No custom voices found on this Grok team.');
    }).catch(error => {
      if (live) { setVoices([]); setStatus(error.message || 'Could not load Grok voices.'); }
    });
    return () => { live = false; };
  }, [revision]);
  return <div className="space-y-2 text-sm">
    <label className="block">Saved Grok voice
      <select className="mt-1 block min-h-11 w-full rounded-lg border border-white/15 bg-zinc-800 px-2 text-white"
        disabled={disabled || !voices.length} value={voices.some(v => v.id === selected) ? selected : ''}
        onChange={event => { const voice = voices.find(v => v.id === event.target.value); if (voice) onReady(voice); }}>
        <option disabled value="">Choose a saved voice</option>
        {voices.map(voice => <option key={voice.id} value={voice.id}>{voice.name} · …{voice.id.slice(-4)}</option>)}
      </select>
    </label>
    {status && <p role="status" className="text-xs text-zinc-300">{status}</p>}
    <p className="text-xs leading-5 text-zinc-300">Direct uploads require Grok Enterprise API access. You can also clone in <a className="text-[#E7C477] underline" href={GROK_VOICE_CONSOLE} target="_blank" rel="noopener noreferrer">Grok Console</a> and refresh here.</p>
    <button type="button" className="min-h-9 text-[#E7C477] underline" disabled={disabled} onClick={() => refresh(n => n + 1)}>Refresh Grok voices</button>
  </div>;
}

export function GrokClonePanel({ onReady, selected, disabled, defaultName = '', source, hideLibrary, onBusy }: Props & {
  onBusy?: (busy: boolean) => void;
  hideLibrary?: boolean; defaultName?: string; source?: { name: string; base64: string };
}) {
  const [name, setName] = useState(defaultName);
  const [recording,setRecording] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CloneResult>();
  const [error, setError] = useState('');
  const pending = useRef(false);
  const epoch = useRef(0);
  useEffect(() => () => { epoch.current++; }, []);
  useEffect(() => { onBusy?.(busy || recording); }, [busy, recording, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);
  const check = result && result.status !== 'failed' && result.status !== 'ready';

  async function create() {
    if (pending.current || disabled || recording || (!check && (!authorized || !name.trim() || (!source && !file)))) return;
    const account = getActiveStorageUserId();
    const token = epoch.current;
    const current = () => token === epoch.current && account === getActiveStorageUserId();
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      let next: CloneResult;
      if (check) next = await api.voice.grokCloneStatus(result.id);
      else {
        const audio = await cropVoiceReference(source || await readCloneSampleFile(file!), 120);
        if (!current()) return;
        next = await api.voice.createGrokClone(name.trim(), audio.base64, authorized, result?.status === 'failed');
      }
      if (!current()) return;
      setResult(next);
      if (next.status === 'ready' && next.voiceId) onReady({id: next.voiceId, name: next.name});
    } catch (failure) {
      if (current()) setError(failure instanceof Error ? failure.message : 'Check your saved Grok voices before retrying.');
    } finally {
      pending.current = false;
      if (current()) setBusy(false);
    }
  }

  return <div className="min-w-0 space-y-3 text-sm">
    {hideLibrary ? <p className="text-xs">Direct uploads require Grok Enterprise API access. You can also clone in <a className="underline" href={GROK_VOICE_CONSOLE} target="_blank" rel="noopener noreferrer">Grok Console</a>.</p> : <GrokLibrary key={result?.voiceId} disabled={disabled || busy} selected={selected || result?.voiceId}
      onReady={voice => { setResult(undefined); setError(''); onReady(voice); }} />}
    <fieldset className="min-w-0 space-y-3 border-t border-white/10 pt-3" disabled={disabled || busy || !!check}>
      <label className="block">Voice name
        <input className="mt-1 block w-full rounded-lg border border-white/15 bg-black/20 p-2" maxLength={80} value={name}
          onChange={event => { setName(event.target.value); setResult(undefined); }} />
      </label>
      {source ? <p className="break-words">Recording · {source.name}</p> :
        <><label className="block">Upload audio or video
          <input ref={input} disabled={recording} type="file" accept="audio/*,video/*" className="mt-2 block w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-[#E7C477] file:px-3 file:py-2 file:text-black"
            onChange={e => { setFile(e.target.files?.[0]); setAuthorized(false); setError(''); setResult(undefined); }} />
        </label>
        <CloneRecorder label="Record a Grok sample" disabled={!!disabled || busy || !!check}
          onStart={()=>setError('')} onActiveChange={setRecording}
          onUse={async recording=>{
            if (input.current) input.current.value='';
            setFile(recording); setAuthorized(false); setResult(undefined); return true;
          }}/>
        {file && <p className="break-words text-xs">Selected · {file.name}</p>}</>}
      <p className="text-xs text-zinc-300">Use one clear speaker. Studio sends up to the first 120 seconds of audio to Grok.</p>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={authorized} onChange={e => setAuthorized(e.target.checked)} />
        I am the speaker or have permission to clone and use this voice.
      </label>
    </fieldset>
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    {result && <p role="status">{result.status === 'ready' ? result.name + ' is ready and selected.' : result.message || result.status}</p>}
    {result?.status !== 'ready' && <button type="button" className="btn-gold-primary min-h-11 px-3 py-2 disabled:opacity-50"
      disabled={busy || disabled || recording || (!check && (!authorized || !name.trim() || (!source && !file)))} onClick={create}>
      {busy ? 'Working…' : check ? 'Check Grok status' : result?.status === 'failed' ? 'Retry Grok clone' : 'Create Grok voice clone'}
    </button>}
  </div>;
}
