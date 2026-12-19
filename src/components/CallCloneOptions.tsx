import { useEffect, useState } from 'react';
import { api } from '../services/apiService';
import { getAllSavedVoices } from '../utils/indexedVoiceDb';
import { isCloneCategory } from '../../shared/cloneCategory';
import type { Persona } from '../types';

export function CallCloneOptions({source, selected}: {source: Persona; selected: string}) {
  const [remote, setRemote] = useState<{voice_id:string;name:string;category:string}[]>([]);
  const [local, setLocal] = useState<{name:string;model:string;providerVoiceId?:string}[]>([]);
  const [status, setStatus] = useState('Loading saved voices…');
  useEffect(() => {
    let live = true;
    void api.voice.getElevenLabsVoices().then(({voices}) => {
      if (live) { setRemote(voices.filter(v=>isCloneCategory(v.category) && v.is_owner !== false && (v.category === 'cloned' || v.is_owner === true))); setStatus(''); }
    }).catch(()=>{if(live)setStatus('ElevenLabs library unavailable');});
    void getAllSavedVoices().then(items=>{
      if(live)setLocal(items.map(({name,model,providerVoiceId})=>({name,model,providerVoiceId})));
    }).catch(()=>{if(live)setStatus('Device library unavailable');});
    return ()=>{live=false;};
  }, []);
  const eleven = new Map<string,string>();
  const other = new Set<string>();
  function add(name:string, engine?:string, id?:string) {
    if (id && (!engine || /^eleven/i.test(engine)) && /^[a-zA-Z0-9]{18,24}$/.test(id)) eleven.set(id,name);
    else other.add(name + (engine ? ' · ' + engine : ''));
  }
  for(const v of local)add(v.name,v.model,v.providerVoiceId);
  for(const v of source.savedVoices || [])add(v.name,v.voiceEngine || v.provider,v.voiceId);
  if(source.voiceId || source.voiceSampleUrl || source.audioSamples?.length)add(source.voiceName || source.name,source.voiceEngine,source.voiceId);
  for(const v of remote)if(!eleven.has(v.voice_id))eleven.set(v.voice_id,v.name);
  const counts = new Map<string,number>();
  for(const name of eleven.values()) counts.set(name,(counts.get(name)||0)+1);
  if(selected && !eleven.has(selected))eleven.set(selected,'Saved selection');
  return <>
    <optgroup label="ElevenLabs · spoken replies">
      <option value="elevenlabs">ElevenLabs · persona default</option>
      {Array.from(eleven,([id,name])=><option key={id} value={'clone:'+id}>{name}{id===source.voiceId?' (current)':(counts.get(name)||0)>1?' · …'+id.slice(-4):''} · ElevenLabs</option>)}
      {status && <option disabled value="status">{status}</option>}
    </optgroup>
    {!!other.size && <optgroup label="Voice Studio only · unavailable for calls">
      {Array.from(other,name=><option disabled key={name} value={'studio-only:'+name}>{name}</option>)}
    </optgroup>}
  </>;
}
