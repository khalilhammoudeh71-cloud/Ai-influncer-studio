import { GrokClonePanel } from './GrokClonePanel';
import { useEffect, useState } from 'react';
import { GROK_VOICE_CONSOLE, grokVoiceId, grokVoiceStorageKey } from '../../shared/grokVoice';
import { getAuthHeaders } from '../services/apiService';
import { accountLocalStorage } from '../utils/accountStorage';

export function GrokVoiceSetup({ personaId, onSave, manualOnly }: { manualOnly?:boolean; personaId?: string; onSave?(id: string): void }) {
  const key = grokVoiceStorageKey(personaId);
  return <GrokVoiceForm key={key} storageKey={key} manualOnly={manualOnly} onSave={onSave} />;
}

function GrokVoiceForm({ storageKey, onSave, manualOnly }: { manualOnly?:boolean; storageKey: string; onSave?(id: string): void }) {
  const [draft, setDraft] = useState(() => accountLocalStorage.getItem(storageKey) || '');
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [voices, setVoices] = useState<{ id: string; name: string }[]>([]);
  const [listStatus, setListStatus] = useState('');
  useEffect(() => {
    if (!open || manualOnly) return;
    const controller = new AbortController();
    setListStatus('Loading saved Grok voices…');
    setVoices([]);
    void (async () => {
      const response = await fetch('/api/native-voice/grok/voices', { headers: await getAuthHeaders(), signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load saved Grok voices.');
      if (controller.signal.aborted) return;
      setVoices(data.voices);
      setListStatus(data.voices.length ? '' : 'This Grok team has no saved custom voices.');
    })().catch(error => { if (!controller.signal.aborted) setListStatus(error.message || 'Could not load saved Grok voices.'); });
    return () => controller.abort();
  }, [open, revision, manualOnly]);
  function save(value = draft) {
    const id = grokVoiceId(value);
    if (!id) { setMessage('Paste a valid Voice ID from Grok Console.'); return; }
    try {
      accountLocalStorage.setItem(storageKey, id);
      if (accountLocalStorage.getItem(storageKey) !== id) throw new Error();
    } catch { setMessage('Could not save on this device.'); return; }
    setDraft(id);
    setMessage('Saved on this device for Grok Direct calls.');
    onSave?.(id);
  }
  return <details onToggle={event => setOpen(event.currentTarget.open)} className="rounded-xl border border-white/15 p-3 text-sm">
    <summary className="cursor-pointer font-medium">{manualOnly ? 'Clone with Grok or enter a Voice ID' : 'Grok custom voice'}</summary>
    <div className="mt-3 space-y-3">
      {!manualOnly && <>
      <label className="block">Saved Grok voice
        <select value={voices.some(voice => voice.id === draft) ? draft : ''} onChange={event => { setDraft(event.target.value); setMessage(''); }} disabled={!voices.length} className="mt-1 block w-full rounded-lg border border-white/20 bg-zinc-800 p-2 text-white">
          <option value="" disabled>Choose a saved voice</option>
          {voices.map(voice => <option key={voice.id} value={voice.id}>{voice.name}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => setRevision(value => value + 1)} className="text-[#E7C477] underline">Refresh saved voices</button>
      {listStatus && <p role="status">{listStatus}</p>}
      </>}
      {open && <details><summary className="cursor-pointer text-[#E7C477]">Clone with Grok</summary>
        <GrokClonePanel hideLibrary onReady={v=>{save(v.id);setRevision(n=>n+1);}} />
      </details>}
      <a href={GROK_VOICE_CONSOLE} target="_blank" rel="noopener noreferrer" className="block text-[#E7C477] underline">Open Grok Console</a>
      <div className="space-y-2">
        <p>Copy the Voice ID from the voice card menu in Grok Console.</p>
        <label className="block">Grok Voice ID<input value={draft} onChange={e => { setDraft(e.target.value); setMessage(''); }} maxLength={128} className="mt-1 block w-full rounded-lg border border-white/20 bg-zinc-800 p-2 text-white" /></label>
      </div>
      <button type="button" onClick={() => save()} className="min-h-11 rounded-lg border border-[#E7C477]/40 px-3 text-[#E7C477]">Save Grok Voice ID</button>
      <p role="status">{message}</p>
    </div>
  </details>;
}
