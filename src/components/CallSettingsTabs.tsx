import {useState} from 'react';
import {ChevronRight, Mic} from 'lucide-react';
import {VOICE_CLONING_MODELS} from '../../shared/voiceCloningModels';

const tabs = [
  ['replies','Replies','How should the call work?'],
  ['voice','Voice','Who should speak?'],
  ['delivery','Delivery','How should it sound?'],
] as const;
export type CallTab = typeof tabs[number][0];

export function CallSettingsTabs({value,select}:{value:CallTab;select:(tab:CallTab)=>void}){
  return <div role="tablist" aria-label="Call settings" className="grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-black/30 p-1">
    {tabs.map(([id,title],index)=><button key={id} type="button" role="tab" id={'call-tab-'+id}
      aria-selected={value===id} aria-controls="call-settings-panel" tabIndex={value===id?0:-1}
      className={'min-h-11 rounded-lg px-1 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-white '+(value===id?'bg-[#E7C477] text-[#19160f]':'text-zinc-300 hover:bg-white/10')}
      onClick={()=>select(id)} onKeyDown={e=>{
        const next=({ArrowLeft:(index+2)%3,ArrowRight:(index+1)%3,Home:0,End:2} as Record<string,number>)[e.key];
        if(next===undefined)return;
        e.preventDefault();select(tabs[next][0]);
        e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
      }}>{title}</button>)}
  </div>;
}

export function tabQuestion(tab:CallTab){return tabs.find(([id])=>id===tab)?.[2];}

const cloning=VOICE_CLONING_MODELS.filter(m=>m.kind==='reference'||m.kind==='enrollment');
export function CloneOptions({choose,allowQwen,direct}:{direct:boolean;choose:(id:string)=>void;allowQwen:boolean}){
  const [model,setModel]=useState('elevenlabs');
  const choice=cloning.find(m=>m.id===model);
  return <details className="rounded-xl border border-[#E7C477]/40 p-3 text-sm">
    <summary className="min-h-6 cursor-pointer font-semibold text-[#E7C477]"><Mic aria-hidden="true" className="mx-1 inline" size={16}/>Clone a voice</summary>
    <div className="mt-3 space-y-3">
      <label className="block">Cloning model
        <select className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-white/15 bg-zinc-800 px-2 text-base text-white sm:text-sm" value={model} onChange={e=>setModel(e.target.value)}>
          <optgroup label="Reusable voice">
            {cloning.filter(m=>m.kind==='enrollment').map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
            {allowQwen && <option value="qwen">Qwen Omni · direct calls</option>}
          </optgroup>
          <optgroup label="Use a reference recording">
            {cloning.filter(m=>m.kind==='reference').map(m=><option key={m.id} value={m.id}>{m.provider} · {m.name}</option>)}
          </optgroup>
        </select>
      </label>
      <p className="text-xs leading-5 text-zinc-300">{choice?.description || 'Switch to Qwen Omni to enroll a voice for direct speech-to-speech calls.'}</p>
      {choice && <p className="text-xs leading-5 text-zinc-300">{direct?'For a persona clone, switch to Studio under Replies and choose Saved voice.':'After saving, choose Saved voice under Voice.'}</p>}
      <button type="button" className="flex min-h-11 w-full items-center justify-between rounded-lg bg-[#E7C477] px-3 font-semibold text-[#19160f]" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');choose(model);}}>
        {choice?'Open persona voice setup':'Set up Qwen Omni'}<ChevronRight size={16}/>
      </button>
    </div>
  </details>;
}
