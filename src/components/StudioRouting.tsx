import {useEffect,useState,useSyncExternalStore} from 'react';
import {accountLocalStorage} from '../utils/accountStorage';
import {defaults,type Mode,type Quality,automatic,routeLabel} from '../../shared/studioRouting';

const key='studio_media_routing_v1';
const subscribe=(fn:()=>void)=>{
  window.addEventListener(key,fn);
  window.addEventListener('storage',fn);
  return ()=>{window.removeEventListener(key,fn);window.removeEventListener('storage',fn)};
};
function snapshot(){return accountLocalStorage.getItem(key)||''}
function decode(value:string):Mode{
  try{
    const data=JSON.parse(value);
    return {adult:data.adult===true,quality:['economy','balanced','premium'].includes(data.quality)?data.quality:'balanced'};
  }catch{return defaults}
}
export function readMode(){return decode(snapshot())}
export function updateMode(change:Partial<Mode>){
  accountLocalStorage.setItem(key,JSON.stringify({...readMode(),...change}));
  window.dispatchEvent(new Event(key));
}
export function useMode(){return decode(useSyncExternalStore(subscribe,snapshot,()=>''))}
export default function StudioRouting({compact=false}:{compact?:boolean}){
  const mode=useMode();
  return <div className="flex flex-wrap items-center justify-end gap-2 py-1 px-3 text-xs" aria-label="Image routing">
    <span className={compact?'sr-only':'hidden sm:inline text-[var(--text-secondary)]'}>Auto images</span>
    <div className="inline-flex rounded-xl border border-white/15 p-0.5">
      {['SFW','NSFW'].map((label,i)=><button type="button" key={label} aria-pressed={mode.adult===!!i}
        className={'px-3 py-2 rounded-lg font-semibold '+(mode.adult===!!i?'bg-[#e7c477] text-black':'')}
        onClick={()=>updateMode({adult:!!i})}>{label}</button>)}
    </div>
    {!mode.adult?<select className="rounded-lg bg-[var(--bg-input)] px-2 py-2" aria-label="Automatic image quality" value={mode.quality}
      onChange={e=>updateMode({quality:e.target.value as Quality})}>
      <option value="economy">Economy</option><option value="balanced">Balanced</option><option value="premium">Premium</option>
    </select>:<span>{routeLabel(automatic('image',mode))}</span>}
    <details className="relative"><summary className="cursor-pointer p-2" aria-label="How routing works">ⓘ</summary>
      <div className="absolute right-0 z-50 w-60 p-4 rounded-xl bg-zinc-900 text-white shadow-xl leading-relaxed">
        Automatic images use GPT Image or Nano Banana in SFW and Seedream 5.5 in NSFW. Manual models and specialized tools keep their own settings. Provider safety rules always apply.
      </div>
    </details>
  </div>
}

let cached:Promise<{id:string}[]>|undefined;
export function useAutoEditor(tool:string){
  const mode=useMode();
  const [available,show]=useState<{id:string}[]>();
  const [problem,fail]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(tool==='closet')return;
    fail(false);
    let live=true;
    if(!cached){
      cached=import('../services/imageService').then(m=>m.fetchEditModels());
      const pending=cached;
      setTimeout(()=>{if(cached===pending)cached=undefined},60000);
    }
    const request=cached;
    request.then(models=>{if(live)show(models)}).catch(()=>{if(request===cached)cached=undefined;if(live)fail(true)});
    return ()=>{live=false};
  },[tool,attempt]);
  const model=available?automatic(tool,mode,true,available):'';
  const retry=problem?()=>setAttempt(n=>n+1):undefined;
  return {model,retry,label:tool==='closet'?'Virtual Try-On':model?routeLabel(model):problem?'Could not load photo editors':available?'No compatible editor available':'Checking available editors…'};
}
