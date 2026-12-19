import { useEffect, useState } from 'react';
import { api } from '../services/apiService';
import { getAllSavedVoices } from '../utils/indexedVoiceDb';
import { isCloneCategory } from '../../shared/cloneCategory';
import type { Persona } from '../types';

import { savedCloneLabel } from '../utils/savedCloneLabel';
import { readQwenVoice } from './QwenVoiceSetup';
import { grokVoiceId, grokVoiceStorageKey } from '../../shared/grokVoice';
import { accountLocalStorage } from '../utils/accountStorage';

export function CallCloneOptions({source, selected, personas=[], grok}: {source: Persona; selected: string; personas?: Persona[]; grok:string}) {
  const [hosted,setHosted]=useState<Array<{id:string;name:string;engine:string}>>([]);
  const [team,setTeam]=useState<Array<{id:string;name:string}>>([]);
  const [missing,setMissing]=useState<string[]>([]);
  const [remote, setRemote] = useState<{voice_id:string;name:string;category:string}[]>([]);
  const [local, setLocal] = useState<{name:string;model:string;providerVoiceId?:string}[]>([]);
  const [status, setStatus] = useState('Loading saved voices…');
  useEffect(() => {
    let live = true;
    function unavailable(name:string){if(live)setMissing(prev=>[...prev,name]);}
    void api.voice.savedModelClones().then(items=>{if(live)setHosted(items);}).catch(()=>unavailable('Hosted'));
    void api.voice.savedGrokClones().then(data=>{if(live)setTeam(data.voices);}).catch(()=>unavailable('Grok'));
    void api.voice.getElevenLabsVoices().then(({voices}) => {
      if (live) { setRemote(voices.filter(v=>isCloneCategory(v.category) && v.is_owner !== false && (v.category === 'cloned' || v.is_owner === true))); setStatus(''); }
    }).catch(()=>{if(live)setStatus('ElevenLabs library unavailable');});
    void getAllSavedVoices().then(items=>{
      if(live)setLocal(items.map(({name,model,providerVoiceId})=>({name,model,providerVoiceId})));
    }).catch(()=>{unavailable('Device');});
    return ()=>{live=false;};
  }, []);
  const eleven = new Map<string,string>();
  const other = new Map<string,string>();
  const grokNames = new Map<string,string>();
  const linked = new Map<string,string>();
  function add(name:string, engine:string|undefined, id:string|undefined, key:string) {
    const label=savedCloneLabel(engine,id);
    if(!label)return;
    if(label==='ElevenLabs' && id) {
      eleven.set(id,name);
      return;
    }
    other.set(label+':'+(id || key),name+' · '+label);
  }
  local.forEach((v,index)=>add(v.name,v.model,v.providerVoiceId,'device'+index));
  for(const v of hosted)add(v.name,v.engine,undefined,v.id);
  for(const p of [...personas.filter(p=>p.id!==source.id),source]){
    for(const v of p.savedVoices || [])add(v.name,v.voiceEngine || v.provider,v.voiceId,v.id);
    if(p.voiceId || p.voiceSampleUrl || p.audioSamples?.length)add(p.voiceName || p.name,p.voiceEngine,p.voiceId,p.id);
    const id=grokVoiceId(accountLocalStorage.getItem(grokVoiceStorageKey(p.id)));
    if(id)grokNames.set(id,p.name);
    const q=p.id!==source.id && readQwenVoice(p.id);
    if(q)linked.set(p.id,q.name+' · Qwen Omni · '+p.name);
  }
  const agent=grokVoiceId(accountLocalStorage.getItem(grokVoiceStorageKey()));
  if(agent && !grokNames.has(agent))grokNames.set(agent,'Super Agent');
  if(grok && !grokNames.has(grok))grokNames.set(grok,source.name);
  for(const v of team)if(grokVoiceId(v.id))grokNames.set(v.id,v.name);
  for(const v of remote)if(!eleven.has(v.voice_id))eleven.set(v.voice_id,v.name);
  const counts = new Map<string,number>();
  for(const name of eleven.values()) counts.set(name,(counts.get(name)||0)+1);
  if(selected && !eleven.has(selected))eleven.set(selected,'Saved selection');
  return <>
    {!!grokNames.size && <optgroup label="Grok · live">
      {Array.from(grokNames,([id,name])=><option key={id} value={'grok:'+id}>{name} · Grok</option>)}
    </optgroup>}
    <optgroup label="ElevenLabs · spoken replies">
      <option value="elevenlabs">ElevenLabs · persona default</option>
      {Array.from(eleven,([id,name])=><option key={id} value={'clone:'+id}>{name}{id===source.voiceId?' (current)':(counts.get(name)||0)>1?' · …'+id.slice(-4):''} · ElevenLabs</option>)}
      {status && <option disabled value="status">{status}</option>}
    </optgroup>
    {!!other.size && <optgroup label="Voice Studio only · unavailable for calls">
      {Array.from(other,([key,name])=><option disabled key={key} value={'studio-only:'+key}>{name}</option>)}
    </optgroup>}
    {!!linked.size && <optgroup label="Available in another persona’s chat">
      {Array.from(linked,([id,name])=><option disabled key={id}>{name}</option>)}
    </optgroup>}
    {missing.map(name=><option disabled key={name}>{name} library unavailable</option>)}
  </>;
}
