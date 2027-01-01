import { useEffect, useState } from 'react';
import { api } from '../services/apiService';
import { getAllSavedVoices } from '../utils/indexedVoiceDb';
import { isCloneCategory } from '../../shared/cloneCategory';
import type { Persona } from '../types';

import { replacementClone, savedCloneLabel } from '../utils/savedCloneLabel';

import { grokVoiceId, grokVoiceStorageKey } from '../../shared/grokVoice';
import { accountLocalStorage } from '../utils/accountStorage';

import { CallVoiceSamples } from './CallVoiceSamples';

type Props = {
  model:string; language:string; studioPersona?:Persona; voiceError?:string;
  source:Persona; selected:string; personas?:Persona[]; grok:string;
  provider:"grok"|"elevenlabs"; value:string; onSelect:(id:string)=>void;
};

export function CallCloneOptions({voiceError, model, language, studioPersona, source, selected, personas=[], grok, provider, value, onSelect}:Props) {
  const [revision,refresh]=useState(0);
  const [team,setTeam]=useState<Array<{id:string;name:string}>>([]);
  const [missing,setMissing]=useState<string[]>([]);
  const [remote, setRemote] = useState<{voice_id:string;name:string;category:string}[]>([]);
  const [local, setLocal] = useState<{name:string;model:string;providerVoiceId?:string}[]>([]);
  const [status, setStatus] = useState('Loading saved voices…');
  useEffect(() => {
    let live = true;
    function unavailable(name:string){if(live)setMissing(prev=>[...prev,name]);}

    if(provider==='grok') {
      setStatus('Loading saved voices…');
      void api.voice.savedGrokClones().then(({voices})=>{
        if(!live)return;
        setTeam(voices);
        setStatus(voices.length ? '' : 'No custom voices found in the connected Grok team.');
      }).catch(error=>{
        if(live)setStatus(error?.status===403 ? 'Only the connected workspace owner can access this Grok library.'
          : error?.status===401 ? 'Sign in again to load your Grok voices.' : 'Could not load Grok voices. Refresh to try again.');
      });
    }
    if(provider==='elevenlabs') void api.voice.getElevenLabsVoices().then(({voices}) => {
      if (live) { setRemote(voices.filter(v=>isCloneCategory(v.category) && v.is_owner !== false && (v.category === 'cloned' || v.is_owner === true))); setStatus(''); }
    }).catch(()=>{if(live)setStatus('ElevenLabs library unavailable');});
    if(provider==='elevenlabs') void getAllSavedVoices().then(items=>{
      if(live)setLocal(items.map(({name,model,providerVoiceId})=>({name,model,providerVoiceId})));
    }).catch(()=>{unavailable('Device');});
    return ()=>{live=false;};
  }, [provider,revision]);
  const eleven = new Map<string,string>();

  const grokNames = new Map<string,string>();

  function add(name:string,engine:string|undefined,id:string|undefined) {
    if(engine==='grok-tts' && id && grokVoiceId(id))grokNames.set(id,name);
    if(id && savedCloneLabel(engine,id)==='ElevenLabs')eleven.set(id,name);
  }
  local.forEach(v=>add(v.name,v.model,v.providerVoiceId));
  for(const p of [...personas.filter(p=>p.id!==source.id),source]){
    for(const v of p.savedVoices || [])add(v.name,v.voiceEngine || v.provider,v.voiceId);
    if(p.voiceId || p.voiceSampleUrl || p.audioSamples?.length)add(p.voiceName || p.name,p.voiceEngine,p.voiceId);
    const id=grokVoiceId(accountLocalStorage.getItem(grokVoiceStorageKey(p.id)));
    if(id)grokNames.set(id,p.name);
  }
  const agent=grokVoiceId(accountLocalStorage.getItem(grokVoiceStorageKey()));
  if(agent && !grokNames.has(agent))grokNames.set(agent,'Super Agent');
  if(grok && !grokNames.has(grok))grokNames.set(grok,source.name);
  for(const v of team)if(grokVoiceId(v.id))grokNames.set(v.id,v.name);
  for(const v of remote)if(!eleven.has(v.voice_id))eleven.set(v.voice_id,v.name);
  const counts = new Map<string,number>();
  for(const name of eleven.values()) counts.set(name,(counts.get(name)||0)+1);
  if(selected && !eleven.has(selected))eleven.set(selected,'Saved selection');
  const isGrok=provider==='grok';
  const choices=isGrok?grokNames:eleven;
  const alternate=!isGrok && !status && voiceError
    ? replacementClone(voiceError, selected || source.voiceId, source.name, remote) : undefined;
  return <div className="space-y-2">
    {alternate && <div className="rounded-xl border border-amber-300/25 p-3 text-sm text-amber-100">
      <p>ElevenLabs lists another voice with the same name. This changes your call voice on this device only.</p>
      <button type="button" className="min-h-11 text-[#E7C477] underline"
        onClick={()=>onSelect('clone:'+alternate.voice_id)}>Use {alternate.name} · …{alternate.voice_id.slice(-4)} for calls</button>
    </div>}
    <CallVoiceSamples studioPersona={studioPersona} key={JSON.stringify([source.id,model,language])} personaId={source.id}
      model={model} language={language} value={value} onSelect={onSelect}
      choices={[
        ...isGrok ? [] : [{value:'elevenlabs', label:'Use persona voice', voiceId:source.voiceId && eleven.has(source.voiceId) ? source.voiceId : undefined}],
        ...Array.from(choices, ([id,name]) => ({
          value:(isGrok?'grok:':'clone:')+id, voiceId:id,
          label:name+(id===source.voiceId?' (persona)':isGrok||(counts.get(name)||0)>1?' · …'+id.slice(-4):''),
        })),
      ]}/>
    {!isGrok && <button type="button" className="min-h-10 text-sm text-[#E7C477] underline" onClick={()=>{setStatus('Loading saved voices…');refresh(n=>n+1);}}>Refresh ElevenLabs voices</button>}
    {isGrok && <button type="button" onClick={()=>refresh(n=>n+1)} className="min-h-10 text-sm text-[#E7C477] underline">Refresh Grok voices</button>}
    {status && <p role="status" className="text-xs text-zinc-400">{status}</p>}
    {missing.map(name=><p key={name} className="text-xs text-zinc-400">{name} library unavailable</p>)}
  </div>;
}
