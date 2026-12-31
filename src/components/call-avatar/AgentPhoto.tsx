import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Camera, Upload, Video, X } from 'lucide-react';
import { getAuthHeaders } from '../../services/apiService';
import { accountLocalStorage, getActiveStorageUserId } from '../../utils/accountStorage';
import { agentCallFace, callPortraits } from './portraits';
import type { Persona } from '../../types';
import { savedPreviewVoice, sampleVoice, PreviewVoiceError } from './previewVoice';
import { VoiceDelayControl } from './VoiceDelayControl';
import type { Greeting } from './greetingReplay';
import { saveDelay } from './voiceDelaySetting';
import { portraitKey } from '../../utils/avatarPortrait';

const key = 'super_agent_call_photo';
const changed = 'super-agent-photo-change';

function subscribe(refresh: () => void) {
  const events = ['storage', 'workspace-sync-status', changed];
  events.forEach(name => window.addEventListener(name, refresh));
  return () => events.forEach(name => window.removeEventListener(name, refresh));
}

function savedPhoto() {
  return accountLocalStorage.getItem(key) || '';
}

export function useAgentPhoto(selected?: Persona) {
  const owner = getActiveStorageUserId() || '';
  const [editingOwner, setEditingOwner] = useState<string>();
  const custom = useSyncExternalStore(subscribe, savedPhoto);
  const face = useMemo(() => agentCallFace(custom, selected), [custom, selected]);
  const photo = useMemo(() => callPortraits(face, true)[0], [face]);
  const savedVoice = useMemo(() => savedPreviewVoice(selected), [selected]);
  return {
    owner, custom, photo, face, savedVoice,
    editing: editingOwner === owner,
    edit: () => setEditingOwner(owner),
    close: () => setEditingOwner(undefined),
  };
}

function Photo({ src, className }: { src?: string; className: string }) {
  const [failed, setFailed] = useState('');
  const [fresh, setFresh] = useState('');
  useEffect(() => {
    if (!src || !src.includes('/storage/v1/object/sign/workspace-media/') && !src.startsWith('supabase-media://')) return;
    if (failed !== src && !src.startsWith('supabase-media://')) return;
    let active = true;
    void import('../../services/workspaceMediaService').then(m => m.resolvePortraitUrl(src))
      .then(url => { if (active) setFresh(url); }).catch(() => {});
    return () => { active = false; };
  }, [src, failed]);
  if (!src || (!fresh && (src === failed || src.startsWith('supabase-media://'))) || (fresh && failed === fresh))
    return <Camera aria-hidden size={20} className="text-[#E7C477]" />;
  return <img className={className} alt="" src={fresh || src} onError={() => setFailed(fresh || src)} />;
}

export function AgentPhotoThumbnail({ photo, edit }: { photo?: string; edit: () => void }) {
  return (
    <button type="button" onClick={edit} title="Change Super Agent avatar" aria-label="Change Super Agent avatar"
      aria-haspopup="dialog" className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-[#E7C477]/50 bg-black hover:border-[#E7C477]">
      <Photo key={photo} src={photo} className="size-full min-h-0 rounded-xl object-contain" />
      <span className="absolute -bottom-1 -right-1 rounded-full border-2 border-[#121214] bg-[#E7C477] p-1 text-black">
        <Camera size={12} aria-hidden />
      </span>
    </button>
  );
}

export function AgentPhotoDialog({ owner, photo, face, custom, savedVoice, close }: ReturnType<typeof useAgentPhoto>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [canPreview, setCanPreview] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState('');
  const [draft, setDraft] = useState('');
  const [voiceChoice, setVoiceChoice] = useState<'saved' | 'sample'>();
  const voice = savedVoice && (voiceChoice ? voiceChoice === 'saved' : !custom && !draft)
    ? savedVoice : sampleVoice;
  const [showVideo, setShowVideo] = useState(false);
  const [greeting, setGreeting] = useState<Greeting>();
  const [suggested, setSuggested] = useState<number>();
  const [liveDelay, setLiveDelay] = useState<number>();
  const [playback, setPlayback] = useState(0);
  const photoId = portraitKey(draft || photo || '');
  useEffect(() => {
    setGreeting(undefined);
    setSuggested(undefined);
    setResult('');
  }, [owner, face?.id, photoId, voice.voiceId, voice.model, voice.language]);
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    const { signal } = controller;
    void getAuthHeaders(owner)
      .then(headers => fetch('/api/native-voice/avatar/options', { headers, signal }))
      .then(async response => {
        if (response.ok && (await response.json()).enabled === true && !signal.aborted) setCanPreview(true);
      }).catch(() => {});
    return () => controller.abort();
  }, [owner]);
  const job = useRef<AbortController | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => { job.current?.abort(); el.close(); };
  }, []);

  function current(signal: AbortSignal) {
    return !signal.aborted && !!owner && owner === getActiveStorageUserId();
  }

  async function choose(file?: File) {
    if (!owner) {
      setError('Sign in to save a photo for Super Agent.');
      return;
    }
    job.current?.abort();
    const { signal } = job.current = new AbortController();
    setError('');
    setResult('');
    setBusy('Checking the photo…');
    setGreeting(undefined);
    setDraft('');
    const url = file ? URL.createObjectURL(file) : '/sample_persona_portrait.jpg';
    try {
      const { readPortrait } = await import('./portrait');
      const { image } = await readPortrait(url, signal);
      if (current(signal)) setDraft(image.toDataURL('image/jpeg', 0.94));
    } catch (err) {
      if (current(signal)) setError(err instanceof Error && /^(Choose |Couldn’t open)/.test(err.message)
        ? err.message : 'Couldn’t check this photo. Try another photo or check your connection.');
    } finally {
      if (file) URL.revokeObjectURL(url);
      if (current(signal)) setBusy('');
    }
  }

  function stopPreview() {
    job.current?.abort();
    job.current = null;
    setTesting(false);
    setShowVideo(false);
    setBusy('');
  }

  async function preview(replay?: Greeting, checkSync = false) {
    const src = draft || photo;
    if (!src || busy || !canPreview) return;
    const { signal } = job.current = new AbortController();
    setError('');
    setResult('');
    setSuggested(undefined);
    setLiveDelay(undefined);
    setTesting(true);
    setBusy(replay ? (checkSync ? 'Checking lip sync…' : 'Replaying · ' + voice.label) : 'Connecting to live video…');
    function complete({ report, sync }: { report: string; sync?: { message: string; suggested?: number } }) {
      if (!current(signal)) return;
      setResult(['Preview complete', report, sync?.message].filter(Boolean).join(' · '));
      setSuggested(sync?.suggested);
    }
    try {
      if (replay) {
        setShowVideo(true);
        const { replayGreeting } = await import('./greetingReplay');
        if (!video.current || !current(signal)) return;
        video.current.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        complete(await replayGreeting(replay, video.current, signal, checkSync, setLiveDelay));
        return;
      }
      setGreeting(undefined);
      const { previewPhoto } = await import('./photoPreview');
      if (!video.current || !current(signal)) return;
      const timing = await previewPhoto(src, owner, voice, video.current, signal, () => {
        video.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        setShowVideo(true);
        setBusy((checkSync ? 'Checking lip sync · ' : 'Playing · ') + voice.label);
      }, checkSync, (message, ms) => {
        if (!current(signal)) return;
        setLiveDelay(ms);
        setBusy(message + ' · ' + voice.label);
      });
      if (current(signal)) {
        setGreeting(timing.greeting);
        if (timing.interrupted) setResult('Preview interrupted. ' + timing.report);
        else complete(timing);
      }
    } catch (err) {
      if (current(signal)) setError(replay ? 'Couldn’t replay this greeting. No new credits were used.' : err instanceof PreviewVoiceError
        ? 'Couldn’t play the selected voice. Check the voice settings and try again.'
        : 'Couldn’t verify sound and video. Check your connection or try another photo.');
    } finally {
      // A media element can only be connected to one Web Audio source.
      if (replay) setPlayback(value => value + 1);
      if (job.current?.signal === signal) {
        setBusy('');
        setTesting(false);
        setShowVideo(false);
      }
    }
  }

  async function save(remove = false) {
    if (busy || (!remove && !draft)) return;
    const { signal } = job.current = new AbortController();
    setError('');
    setBusy('Saving…');
    try {
      if (!current(signal)) throw Error();
      if (remove) accountLocalStorage.removeItem(key);
      else {
        // Save a private media reference. Never put a multi-megabyte camera photo in local storage.
        const { persistMediaStringsForPlayback } = await import('../../services/workspaceMediaService');
        if (!current(signal)) return;
        const [saved] = await persistMediaStringsForPlayback([draft]);
        if (!current(signal)) return;
        accountLocalStorage.setItem(key, saved);
      }
      window.dispatchEvent(new Event(changed));
      close();
    } catch {
      if (!signal.aborted) {
        setError('Couldn’t save your avatar. Check your connection and try again.');
        setBusy('');
      }
    }
  }

  const caption = draft ? 'Preview · Original framing' : custom ? 'Your Super Agent photo'
    : !face ? 'Using the sample photo' : photo ? 'Using ' + face.name + '’s photo' : 'No photo selected';

  return (
    <dialog ref={dialog} aria-labelledby="agent-photo-title" onCancel={close}
      className="m-auto max-h-[90dvh] w-[min(92vw,390px)] overflow-y-auto rounded-3xl border border-white/10 bg-[#1c1c20] p-5 text-zinc-100 shadow-2xl backdrop:bg-black/70">
      <div className="flex items-center justify-between gap-3">
        <h2 id="agent-photo-title" className="text-lg font-semibold">Super Agent avatar</h2>
        <button type="button" className="grid size-10 place-items-center rounded-full hover:bg-white/10" aria-label="Close avatar settings" onClick={close}><X size={18} /></button>
      </div>
      <p className="mt-1 text-sm leading-5 text-zinc-300">Choose a photo with one clear face looking forward. It stays with Super Agent across chats and personas.</p>
      <div className="relative my-4 grid h-[min(36dvh,300px)] place-items-center overflow-hidden rounded-2xl bg-black">
        <video key={playback} ref={video} hidden={!testing} className="absolute inset-0 h-full w-full object-contain" playsInline disableRemotePlayback />
        {!showVideo && <Photo key={draft || photo} src={draft || photo} className="relative h-full min-h-0 w-full bg-black object-contain" />}
      </div>
      <p role="status" className="mb-3 text-center text-xs text-zinc-300">{busy || result || caption}</p>
      {error && <p role="alert" className="mb-3 text-sm text-amber-200">{error}</p>}
      <input ref={input} type="file" accept="image/*" aria-label="Super Agent photo" hidden onChange={e => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = '';
        if (file) void choose(file);
      }} />
      {!testing && <div className="flex flex-wrap gap-2 text-sm font-semibold">
        <button type="button" disabled={!!busy} onClick={() => input.current?.click()}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#E7C477]/40 px-3 text-[#F2D58D] hover:bg-white/5 disabled:opacity-50">
          <Upload size={16} />{draft || custom ? 'Change photo' : 'Upload photo'}
        </button>
        {draft && <button type="button" disabled={!!busy} onClick={() => void save()}
          className="min-h-11 flex-1 rounded-xl bg-[#E7C477] px-3 text-black disabled:opacity-50">Use photo</button>}
      </div>}
      {canPreview && !draft && !testing && photo !== '/sample_persona_portrait.jpg' &&
        <button type="button" disabled={!!busy} onClick={() => void choose()}
          className="mt-2 min-h-10 w-full text-sm font-medium text-zinc-300 hover:text-white">Try sample photo</button>}
      {canPreview && (draft || photo) && <div className="mt-2 text-center">
        <VoiceDelayControl testing={testing} autoDelay={testing ? liveDelay : undefined} onAdjust={() => {
          setResult('');
          setSuggested(undefined);
          setLiveDelay(undefined);
          if (testing) setBusy('Manual timing · ' + voice.label);
        }} />
        {savedVoice ? <label className="flex min-h-10 items-center gap-3 text-sm text-zinc-300">
          Preview voice
          <select value={voice === sampleVoice ? 'sample' : 'saved'} disabled={!!busy} onChange={event => {
            setVoiceChoice(event.target.value === 'saved' ? 'saved' : 'sample');
            setGreeting(undefined);
            setResult('');
            setError('');
          }} className="min-h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-2 text-zinc-100">
            <option value="saved">{savedVoice.label}</option>
            <option value="sample">{sampleVoice.label}</option>
          </select>
        </label> : <p className="text-xs text-zinc-300">Preview uses a sample voice</p>}
        {greeting && !testing && <div className="mt-2 space-y-2">
          {suggested !== undefined && <button type="button" disabled={!!busy} onClick={() => {
            saveDelay(suggested);
            void preview(greeting);
          }} className="min-h-10 w-full rounded-xl bg-[#E7C477] px-3 text-sm font-semibold text-black">
            Delay {suggested < 0 ? 'video' : 'voice'} by {Math.abs(suggested)} ms and replay
          </button>}
          <div className="flex flex-wrap gap-2 text-sm font-semibold text-[#F2D58D]">
            <button type="button" disabled={!!busy} onClick={() => void preview(greeting)}
              className="min-h-10 flex-1 rounded-xl border border-[#E7C477]/40 px-2">Replay greeting</button>
            <button type="button" disabled={!!busy} onClick={() => void preview(greeting, true)}
              className="min-h-10 flex-1 rounded-xl border border-[#E7C477]/40 px-2">Check lip sync</button>
          </div>
          <p className="text-xs text-zinc-300">Replay and check this clip for free on this device.</p>
        </div>}
        <button type="button" disabled={!!busy && !testing} onClick={() => testing ? stopPreview() : void preview()}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#F2D58D] hover:bg-white/5 disabled:opacity-50">
          <Video size={16} />{testing ? 'Stop preview' : 'Test live video'}
        </button>
        {!testing && <button type="button" disabled={!!busy} onClick={() => void preview(undefined, true)}
          className="min-h-10 rounded-xl px-3 text-sm font-semibold text-[#F2D58D] hover:bg-white/5">
          Long sync test (~30s)
        </button>}
        <p className="text-xs leading-4 text-zinc-400">Both live tests use voice credits and avatar time. LemonSlice and LiveKit process this photo and sample speech. Auto sync tracks lip movement on this device. Your mic stays off.</p>
      </div>}
      {custom && !draft && <button type="button" disabled={!!busy} onClick={() => void save(true)}
        className="mt-2 min-h-10 w-full text-xs font-medium text-zinc-300 hover:text-white">Reset to default</button>}
    </dialog>
  );
}
