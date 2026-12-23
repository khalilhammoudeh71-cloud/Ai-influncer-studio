import {useRef,useState} from 'react';
import type {RepairBox} from '../../shared/repair';

export default function RepairSelection({src,boxes,change}:{src:string;boxes:RepairBox[];change:(boxes:RepairBox[])=>void}){
  const start=useRef<[number,number]|undefined>(undefined);
  const [draft,setDraft]=useState<RepairBox>();
  function point(event:React.PointerEvent<HTMLDivElement>):[number,number]{
    const rect=event.currentTarget.getBoundingClientRect();
    const unit=(v:number)=>Math.max(0,Math.min(1000,Math.round(v*1000)));
    return [unit((event.clientY-rect.top)/rect.height),unit((event.clientX-rect.left)/rect.width)];
  }
  function selection(event:React.PointerEvent<HTMLDivElement>):RepairBox{
    const [y,x]=start.current!,[b,r]=point(event);
    return [Math.min(y,b),Math.min(x,r),Math.max(y,b),Math.max(x,r)];
  }
  function cancel(){start.current=undefined;setDraft(undefined)}
  return <>
    <p>Drag around the detail to repair, leaving a little space at the edges. Only highlighted areas will change.</p>
    <div className="relative mx-auto w-fit max-w-full touch-none select-none cursor-crosshair"
      onPointerDown={e=>{if(!e.isPrimary||e.button!==0||boxes.length>=8)return;e.currentTarget.setPointerCapture(e.pointerId);start.current=point(e)}}
      onPointerMove={e=>{if(e.isPrimary&&start.current)setDraft(selection(e))}}
      onPointerCancel={cancel}
      onPointerUp={e=>{
        if(!e.isPrimary||!start.current)return;
        const box=selection(e);cancel();
        if(box[2]-box[0]>8&&box[3]-box[1]>8)change([...boxes,box]);
      }}>
      <img draggable={false} className="block max-w-full max-h-[48dvh] rounded-xl" src={src} alt="Starting photo"/>
      {(draft?[...boxes,draft]:boxes).map(([y,x,b,r],i)=><span key={i} className="absolute border-2 border-amber-300 bg-amber-300/20 pointer-events-none"
        style={{top:y/10+'%',left:x/10+'%',width:(r-x)/10+'%',height:(b-y)/10+'%'}}/>)}
    </div>
    <div className="flex items-center gap-4">
      <span role="status">{boxes.length} selected</span>
      {boxes.length>0&&<><button type="button" className="underline min-h-11" onClick={()=>change(boxes.slice(0,-1))}>Undo area</button>
      <button type="button" className="underline min-h-11" onClick={()=>change([])}>Clear areas</button></>}
    </div>
  </>
}
