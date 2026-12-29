import { useEffect, useState } from 'react';
import { grokVoiceId, grokVoiceStorageKey } from '../../shared/grokVoice';
import { accountLocalStorage } from '../utils/accountStorage';
import { getAuthHeaders } from '../services/apiService';

const storageKey = (id: string) => 'studio:' + grokVoiceStorageKey(id);
export function savedStudioGrokVoice(id: string) {
  return grokVoiceId(accountLocalStorage.getItem(storageKey(id)) ?? accountLocalStorage.getItem(grokVoiceStorageKey(id)));
}

export function StudioGrokVoice({personaId, onChange}: {personaId:string; onChange:()=>void}) {
  const [voices, setVoices] = useState<{id:string; name:string}[]>([]);
  const [status, setStatus] = useState('');
  const [revision, setRevision] = useState(0);
  const selected = savedStudioGrokVoice(personaId);
  useEffect(() => {
    const controller = new AbortController();
    setStatus('Loading Grok clones…');
    setVoices([]);
    void (async () => {
      const response = await fetch('/api/native-voice/grok/voices', {headers:await getAuthHeaders(), signal:controller.signal});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load Grok voices.');
      if (controller.signal.aborted) return;
      setVoices(data.voices);
      setStatus(data.voices.length ? '' : 'No clones found on this Grok team.');
    })().catch(error => { if (!controller.signal.aborted) setStatus(error.message); });
    return () => controller.abort();
  }, [personaId, revision]);
  return <div className="space-y-2 text-sm">
    <label className="block">Saved Grok clone
      <select className="mt-1 block w-full rounded-lg border border-white/20 bg-zinc-800 p-2" disabled={!voices.length}
        value={voices.some(v=>v.id===selected) ? selected : ''} onChange={event=>{
          try {
            accountLocalStorage.setItem(storageKey(personaId),event.target.value);
            if (savedStudioGrokVoice(personaId)!==event.target.value) throw new Error();
            setStatus('');
            onChange();
          } catch { setStatus('Could not save your selection on this device.'); }
        }}>
        <option value="" disabled>Choose a clone</option>
        {voices.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
    </label>
    {status && <p role="status">{status}</p>}
    <button type="button" className="text-[#E7C477] underline" onClick={()=>setRevision(n=>n+1)}>Refresh saved voices</button>
  </div>;
}
