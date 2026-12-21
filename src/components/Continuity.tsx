import {planSections,type Section} from '../../shared/continuity';
export function Continuity({model,seconds,sections,enabled,change}:{model:string;seconds:number;sections?:Section[];enabled:boolean;change:(v:boolean)=>void}){
  if(!model.startsWith('wavespeed-v2v:')||/extend|motion-control|reference-to-video|lip-sync|avatar/i.test(model))return null;
  if(!Number.isFinite(seconds)||!seconds)return <span>Up to 30 seconds · Background editing</span>;
  if(seconds>30.05||seconds<.4999)return <span>Choose a video between 0.5 and 30 seconds.</span>;
  const ranges=sections??[{start:0,end:Math.min(seconds,30)}];
  const basic=planSections(model,ranges,false).length;
  const extra=planSections(model,ranges,true).length;
  return <span className="block space-y-1 text-xs text-[var(--text-secondary)]">
    {basic>ranges.length&&<label className="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" className="accent-[#e7c477]" checked={enabled} onChange={e=>change(e.target.checked)}/>
      Enhanced Continuity · Overlap cuts {extra>basic?'('+extra+' parts instead of '+basic+')':''} · May cost more
    </label>}
    <span className="block">{enabled?extra:basic} paid {(enabled?extra:basic)===1?'part':'parts'} · Original audio · You can leave once queued.</span>
  </span>
}
