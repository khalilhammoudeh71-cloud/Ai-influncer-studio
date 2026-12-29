import {useEffect, useState} from 'react';
import {getAuthHeaders} from '../services/apiService';

type Model = {id:string; group:string};
const fallback = 'gemini-3.8-flash';
function label(id:string) {
  if (id.startsWith('custom:')) return id.slice(7);
  if (id.startsWith('claude-')) id=id.replace(/-(\d+)-(\d+)(?=@|$)/,'-$1.$2');
  return id.replace(/^gpt-/,'GPT ').replace(/^gemini-/,'Gemini ').replace(/^claude-/,'Claude ')
    .replace(/^deepseek-/,'DeepSeek ').replace(/^qwen/,'Qwen ').replace(/^glm-/,'GLM ')
    .replace(/-([a-z]+)(?=-|$)/g,' $1').replace(/ (\w)/g,(_,letter)=>' '+letter.toUpperCase());

}
export function HostedReplySelect({value,onChange,className}:{value:string;onChange:(id:string)=>void;className:string}) {
  const [models,setModels]=useState<Model[]>([]);
  const [revision,retry]=useState(0);
  const [status,setStatus]=useState('Loading models…');
  useEffect(()=>{
    const controller=new AbortController();
    setStatus('Loading models…');
    void (async()=>{
      const response=await fetch('/api/native-voice/elevenlabs/replies',{headers:await getAuthHeaders(),signal:controller.signal});
      if(!response.ok)throw new Error();
      const data=await response.json();
      if(!controller.signal.aborted){setModels(data.models);setStatus('');}
    })().catch(()=>{if(!controller.signal.aborted)setStatus('Could not load the full ElevenLabs catalog.');});
    return ()=>controller.abort();
  },[revision]);
  const choices=models.length?models:[{id:fallback,group:'Google'}];
  return <div className="space-y-1">
    <label className="block text-sm text-zinc-300">Reply model for ElevenLabs hosted calls
      <select className={className} value={value} onChange={e=>onChange(e.target.value)}>
        {!choices.some(m=>m.id===value) && <option disabled value={value}>{label(value)} · {status?'saved':'unavailable'}</option>}
        {[...new Set(choices.map(m=>m.group))].map(group=><optgroup key={group} label={group}>
          {choices.filter(m=>m.group===group).map(({id})=><option key={id} value={id}>{label(id)}</option>)}
        </optgroup>)}
      </select>
    </label>
    {status && <p role="status" className="text-xs text-zinc-400">{status} {status.startsWith('Could') && <button type="button" className="underline" onClick={()=>retry(n=>n+1)}>Retry</button>}</p>}
  </div>;
}
