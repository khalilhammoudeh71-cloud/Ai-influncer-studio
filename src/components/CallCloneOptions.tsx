import { useEffect, useState, useRef, useLayoutEffect } from 'react';
import { api } from '../services/apiService';
import { getAllSavedVoices } from '../utils/indexedVoiceDb';
import { isCloneCategory } from '../../shared/cloneCategory';
import type { Persona } from '../types';

import { savedCloneLabel } from '../utils/savedCloneLabel';
import { readQwenVoice } from './QwenVoiceSetup';
import { grokVoiceId, grokVoiceStorageKey } from '../../shared/grokVoice';
import { accountLocalStorage } from '../utils/accountStorage';

import { Check, ChevronDown, ChevronRight, ArrowLeft, X } from 'lucide-react';

type Choice = { id:string; name:string; disabled?:boolean };
type Props = {
  source:Persona; selected:string; personas?:Persona[]; grok:string; qwen?:string;
  locked:boolean; value:string; onSelect:(id:string)=>void;
};

export function CallCloneOptions({source, selected, personas=[], grok, qwen, locked, value, onSelect}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const [page,setPage]=useState('');
  const [query,setQuery]=useState('');
  useLayoutEffect(()=>{
    if(!dialog.current?.open)return;
    if(list.current)list.current.scrollTop=0;
    dialog.current.querySelector<HTMLButtonElement>('header button')?.focus();
  },[page]);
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
  const other = new Map<string,Map<string,string>>();
  const grokNames = new Map<string,string>();
  const linked = new Map<string,string>();
  function add(name:string, engine:string|undefined, id:string|undefined, key:string) {
    const label=savedCloneLabel(engine,id);
    if(!label)return;
    if(label==='ElevenLabs' && id) {
      eleven.set(id,name);
      return;
    }
    const service=label.split(' · ')[0];
    const rows=other.get(service) || new Map<string,string>();
    rows.set(label+':'+(id || key),name+' · '+label);
    other.set(service,rows);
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
  const groups=new Map<string,Choice[]>([
    ['Qwen Omni',[{id:'qwen',name:qwen || 'Set up clone'},...Array.from(linked,([id,name])=>({id:'linked:'+id,name:name+' (other persona)',disabled:true}))]],
    ['Grok',[...Array.from(grokNames,([id,name])=>({id:'grok:'+id,name})),...(!grok ? [{id:'grok',name:'Set up clone'}] : [])]],
    ['ElevenLabs',[{id:'elevenlabs',name:'Persona default'},...Array.from(eleven,([id,name])=>({
      id:'clone:'+id,name:name+(id===source.voiceId?' (current)':(counts.get(name)||0)>1?' · …'+id.slice(-4):'')
    }))]],
  ]);
  for(const [service,items] of other){
    groups.set(service,[...groups.get(service)||[],...Array.from(items,([id,name])=>({id:'other:'+id,name,disabled:true}))]);
  }
  const direct=locked?[]:[
    {id:'studio',name:'Studio · use chat model'},{id:'openai',name:'OpenAI Realtime'},
    {id:'gemini',name:'Gemini Live'},{id:'hume',name:'Hume EVI'}
  ];
  const current=[...groups].find(([,rows])=>rows.some(row=>row.id===value));
  const summary=current ? current[0]+' · '+current[1].find(row=>row.id===value)?.name : direct.find(row=>row.id===value)?.name;
  const rows=groups.get(page) || [];
  const matches=rows.filter(row=>row.name.toLowerCase().includes(query.trim().toLowerCase()));
  const button='flex w-full min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E7C477] disabled:text-zinc-400';
  function navigate(target:string){setQuery('');setPage(target);}
  function choice(row:Choice){
    return <button key={row.id} type="button" disabled={row.disabled} aria-pressed={row.id===value}
      onClick={()=>{onSelect(row.id);dialog.current?.close();}}
      className={button+(row.id===value?' bg-[#E7C477]/10 text-[#E7C477]':'')}>
      <span className="flex-1 break-words">{row.name}</span>{row.id===value && <Check size={17}/>}
    </button>;
  }
  return <>
    <div className="text-sm text-zinc-300">Call with</div>
    <button type="button" aria-label={'Call with '+summary} aria-haspopup="dialog"
      className={button+' border border-white/15 bg-zinc-800'}
      onClick={()=>{navigate('');dialog.current?.showModal();}}>
      <span className="min-w-0 flex-1 truncate">{summary}</span><ChevronDown size={17}/>
    </button>
    <dialog ref={dialog} aria-label={page || 'Choose provider'}
      onCancel={event=>{if(page){event.preventDefault();navigate('');}}}
      onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close();}}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-white/10 bg-zinc-900 p-0 text-white shadow-2xl backdrop:bg-black/70">
      <div className="flex max-h-[80dvh] flex-col">
        <header className="flex shrink-0 items-center gap-2 border-b border-white/10 p-3">
          {page && <button type="button" aria-label="Back to providers" className="grid size-10 place-items-center rounded-xl hover:bg-white/10" onClick={()=>navigate('')}><ArrowLeft size={18}/></button>}
          <h3 className="flex-1 truncate px-1 font-semibold">{page || 'Choose provider'}</h3>
          <button type="button" aria-label="Close picker" className="grid size-10 place-items-center rounded-xl hover:bg-white/10" onClick={()=>dialog.current?.close()}><X size={18}/></button>
        </header>
        {rows.length>6 && <input type="search" aria-label="Search voices" placeholder="Search voices" className="mx-3 mt-3 shrink-0 rounded-xl border border-white/10 bg-black/20 p-3 text-sm" value={query} onChange={e=>setQuery(e.target.value)}/>}
        <div ref={list} className="min-h-0 overflow-y-auto overscroll-contain p-2">
          {page ? <>
            {rows.length>0 && rows.every(row=>row.disabled) && <p className="p-3 text-xs text-zinc-400">Voice Studio only · unavailable for calls</p>}
            {matches.map(choice)}
            {!matches.length && <p className="p-3 text-sm">No matching voices</p>}
            {page==='ElevenLabs' && status && <p role="status" className="p-3 text-xs">{status}</p>}
          </> : <>
            {Array.from(groups,([name,items])=><button type="button" key={name} onClick={()=>navigate(name)}
              className={button+(current?.[0]===name?' bg-[#E7C477]/10 text-[#E7C477]':'')}>
              <span className="flex-1">{name}</span>
              {items.every(row=>row.disabled) && <span className="text-xs text-zinc-400">Studio only</span>}
              {current?.[0]===name && <Check size={16}/>}<ChevronRight size={17}/>
            </button>)}
            {!!direct.length && <div className="mt-2 border-t border-white/10 pt-2">{direct.map(choice)}</div>}
            {missing.map(name=><p key={name} className="p-2 text-xs text-zinc-400">{name} library unavailable</p>)}
          </>}
        </div>
      </div>
    </dialog>
  </>;
}
