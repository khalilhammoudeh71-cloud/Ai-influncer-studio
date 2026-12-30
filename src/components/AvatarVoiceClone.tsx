import { isMiniMaxClone, SPOKEN_CLONE_MODELS, voiceSamplePolicy } from '../../shared/voiceCloningModels';
import { CloneModelOptions } from './SpokenModels';
import CloneRecorder from './CloneRecorder';
import { Upload } from 'lucide-react';
import { GrokClonePanel } from './GrokClonePanel';
import { checkSpokenClone, prepareSpokenClone, type SpokenClone } from '../services/spokenClones';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { CloneResult } from '../../shared/personaVoiceLifecycle';
import { readCloneSampleFile } from '../utils/audioUtils';

type CloneProps = { onReady: (voice: SpokenClone) => void };

export default function AvatarVoiceClone({onReady}: CloneProps) {
  const [engine, setEngine] = useState('elevenlabs');
  const [locked, setLocked] = useState(false);
  return (
    <details className="rounded-xl border border-white/15 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Clone a voice</summary>
      <label className="my-3 block text-sm">Cloning provider
        <select value={engine} disabled={locked} onChange={e => setEngine(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-white/15 bg-zinc-800 px-2 text-white">
          <CloneModelOptions />
        </select>
      </label>
      {engine === 'grok-tts' ? <GrokClonePanel onReady={voice => onReady({...voice, engine: 'grok-tts'})} /> :
        <SampleCloneForm key={engine} engine={engine} onReady={onReady} onBusy={setLocked}/>}
    </details>
  );
}

export function SampleCloneForm({engine, onReady, onBusy, defaultName = '', disabled = false}: CloneProps & {
  engine: string; defaultName?: string; disabled?: boolean; onBusy?: (busy: boolean) => void;
}) {
  const model = SPOKEN_CLONE_MODELS.find(m => m.id === engine)!;
  const policy = voiceSamplePolicy(model);
  const [transcript, setTranscript] = useState('');
  const [name, setName] = useState(defaultName.slice(0,80));
  const [sample, setSample] = useState<{ name: string; base64: string }>();
  const [recording,setRecording] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [result, setResult] = useState<CloneResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const sampleInput = useRef<HTMLInputElement>(null);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; onBusy?.(false); };
  }, [onBusy]);
  useEffect(() => { onBusy?.(busy || recording); }, [busy, recording, onBusy]);

  async function run(action: 'clone' | 'check' | 'retry') {
    if (pending.current || recording || (action === 'check' ? !result : !sample || !name.trim() || !authorized)) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const next = action === 'check' && result
        ? await checkSpokenClone(engine, result.id)
        : await prepareSpokenClone(engine, name.trim(), sample!, authorized, transcript, action === 'retry');
      if (!mounted.current) return;
      setResult(next.result);
      if (next.voice) onReady(next.voice);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not clone this voice.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!result) void run('clone');
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 text-sm">
        <p className="text-xs leading-5 text-zinc-300">{model.description} {model.kind === 'reference' && 'This voice uses the recording for each render.'}</p>
        <p className="text-xs text-zinc-400">One recording · {isMiniMaxClone(engine) ? '10–300 seconds' : `first ${policy.seconds} seconds`}</p>
        <fieldset disabled={disabled || busy || Boolean(result)} className="min-w-0 space-y-3">
          <label className="block">Voice name
            <input required maxLength={80} value={name} onChange={event => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 p-2" />
          </label>
          <div className="space-y-2">
            <p>Voice sample</p>
            <button type="button" disabled={recording} onClick={() => sampleInput.current?.click()}
              className="btn-gold-primary flex min-h-11 w-full items-center justify-center gap-2 px-3 py-2">
              <Upload size={16} aria-hidden="true" />
              {sample ? "Replace audio or video" : "Upload audio or video"}
            </button>
            <CloneRecorder limit={policy.seconds} label="Record a voice sample" disabled={busy || !!result} onStart={()=>setError('')} onActiveChange={setRecording}
              onUse={async file=>{
                try {
                  setSample(await readCloneSampleFile(file));setTranscript('');setAuthorized(false);return true;
                } catch {setError('Could not read the recording. Please try again.');return false;}
              }}/>
            <input ref={sampleInput} type="file" hidden accept="audio/*,video/*,.mp3,.wav,.m4a,.mp4,.mov,.webm"
              onChange={async event => {
                const file = event.currentTarget.files?.[0];
                if (!file || pending.current) return;
                event.currentTarget.value = '';
                pending.current = true;
                setBusy(true);
                setAuthorized(false);
                setSample(undefined);
                setError('');
                try {
                  setSample(await readCloneSampleFile(file));setTranscript('');
                } catch (failure) {
                  setError(failure instanceof Error ? failure.message : 'Could not read the voice sample.');
                } finally {
                  pending.current = false;
                  setBusy(false);
                }
              }} />
            <p className="text-xs text-[var(--text-secondary)]">For video, the studio uses the audio track.</p>
          </div>
          {sample && <p className="break-words">{sample.name}</p>}
          {model.kind === 'reference' && <label className="block">Recording transcript {model.transcriptRequired ? '(required)' : '(optional)'}
            <textarea rows={2} maxLength={5000} required={model.transcriptRequired} value={transcript}
              onChange={e=>setTranscript(e.target.value)} placeholder="Exact words spoken in the recording"
              className="mt-1 block w-full rounded-lg border border-white/15 bg-black/20 p-2"/>
          </label>}
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={authorized} onChange={event => setAuthorized(event.target.checked)} />
            I am the speaker or have permission to clone and use this voice.
          </label>
        </fieldset>
        {error && <p role="alert" className="text-rose-300">{error}</p>}
        {result && <p role="status">{result.status === 'ready' ? 'Voice ready and selected.' : result.message || result.status}</p>}
        {result?.audioUrl && <audio controls src={result.audioUrl} className="w-full" />}
        {!result && <button type="submit" className="btn-gold-primary px-3 py-2 disabled:opacity-50"
          disabled={disabled || busy || recording || !name.trim() || !sample || !authorized || (model.transcriptRequired && !transcript.trim())}>
          {busy ? 'Preparing voice…' : model.kind === 'reference' ? 'Generate voice preview' : 'Create voice clone'}</button>}
        {result && result.status !== 'ready' && <button type="button" disabled={busy} className="underline"
          onClick={() => void run('check')}>Check status</button>}
        {result?.status === 'failed' && <button type="button" disabled={busy} className="block underline"
          onClick={() => void run('retry')}>Retry clone</button>}
        {engine === 'elevenlabs' && result?.status === 'verification_required' && <a className="block underline" href="https://elevenlabs.io/app/voices"
          target="_blank" rel="noreferrer">Verify speaker in ElevenLabs</a>}
        {result && <button type="button" disabled={busy} className="block underline" onClick={() => {
          setResult(undefined);
          setSample(undefined);
          setAuthorized(false);
          setTranscript('');
          setName(defaultName.slice(0,80));
          setError('');
        }}>Start a new clone</button>}
    </form>
  );
}
