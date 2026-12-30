import { requestedCount, useAgentBrief } from './AgentBrief';
import {useEffect,useRef,useState} from 'react';
import {Check,Download,Film,LoaderCircle,Maximize2,ScanFace,Upload,X} from 'lucide-react';
import type {Portrait,PortraitSet} from './portraitExtraction';
import {shotLabel} from './frameSelection';
import './VideoPortraits.css';

type Props={
  remaining?:number;
  disabled?:boolean;
  onAdd?:(frames:Portrait[],clip:Blob|undefined,progress:(s:string)=>void)=>Promise<void>;
};
function useUrl(file?:Blob) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    if(!file){setUrl('');return;}
    const value=URL.createObjectURL(file);
    setUrl(value);
    return ()=>URL.revokeObjectURL(value);
  },[file]);
  return url;
}
function nameFor(f:Portrait,i:number){
  return String(i+1).padStart(2,'0')+'-'+shotLabel(f.capture).toLowerCase().replace('¾','three-quarter').replace(/[^a-z]+/g,'-')+'-'+f.capture.time.toFixed(2)+'s.jpg';
}
function save(blob:Blob,name:string) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function Tile({frame,index,selected,toggle,blocked}:{frame:Portrait;index:number;selected:boolean;toggle:()=>void;blocked:boolean}){
  const url=useUrl(frame.blob),dialog=useRef<HTMLDialogElement>(null);
  const label=shotLabel(frame.capture)+' · '+frame.capture.time.toFixed(2)+'s';
  return <article className={selected?'vp-picked':''}>
    <button type="button" className="vp-photo" aria-label={'Preview '+label} onClick={()=>dialog.current?.showModal()}>
      <img alt={label} src={url}/><Maximize2 size={14}/>
    </button>
    <div className="vp-row">
      <button className="vp-check" type="button" disabled={blocked} aria-pressed={selected} onClick={toggle}>
        <span>{selected&&<Check size={13}/>}</span><span>{shotLabel(frame.capture)}<small>{frame.capture.time.toFixed(2)}s</small></span>
      </button>
      <a href={url} download={nameFor(frame,index)} aria-label={'Download '+label}><Download size={16}/></a>
    </div>
    <dialog ref={dialog} aria-label={'2K preview · '+label}>
      <div className="vp-row"><strong>{label}</strong>
        <button type="button" aria-label="Close preview" onClick={()=>dialog.current?.close()}><X size={21}/></button>
      </div>
      <img src={url} alt={label}/>
    </dialog>
  </article>;
}

export default function VideoPortraits({remaining=30,disabled,onAdd}:Props) {
  const brief = useAgentBrief('video-portraits','new-persona','edit-persona');
  const [count,setCount]=useState(String(Math.max(1,Math.min(requestedCount(brief?.prompt,'frames',6),remaining))));
  const [file,setFile]=useState<File | undefined>(()=>brief?.files.find(file=>file.type.startsWith('video/')));
  const [progress,setProgress]=useState<{label:string;value:number}>();
  const [error,setError]=useState('');
  const [result,setResult]=useState<PortraitSet>();
  const [selected,setSelected]=useState<Portrait[]>([]);
  const [motion,setMotion]=useState(true);
  const [adding,setAdding]=useState(false);
  const ctrl=useRef<AbortController|null>(null),input=useRef<HTMLInputElement>(null);
  const url=useUrl(file),clipUrl=useUrl(result?.clip);
  const busy=!!progress || adding || disabled;
  const valid=Number.isInteger(Number(count)) && +count>0 && +count<=remaining;
  useEffect(()=>()=>ctrl.current?.abort(),[]);
  function change(next?:File) {
    if(busy)return;
    setError('');setFile(next);setResult(undefined);setSelected([]);setMotion(true);
  }
  async function scan(){
    if(!file||busy||!valid||ctrl.current)return;
    const run=new AbortController();ctrl.current=run;
    setError('');setProgress({label:'Opening video',value:0});
    try{
      const {extractPortraits}=await import('./portraitExtraction');
      run.signal.throwIfAborted();
      const next=await extractPortraits(file,+count,!!onAdd,(label,value)=>setProgress({label,value}),run.signal);
      run.signal.throwIfAborted();setResult(next);setSelected(next.frames);
      if(next.frames.length) brief?.result?.('Extracted '+next.frames.length+' portraits. The first frame is available for another app.',
        new File([next.frames[0].blob],nameFor(next.frames[0],0),{type:next.frames[0].blob.type}));
    } catch(e){if(!run.signal.aborted)setError(e instanceof Error?e.message:'Could not read this video. Try an H.264 MP4.');}
    finally{ctrl.current=null;setProgress(undefined);}
  }
  async function finish(){
    if(busy||!result||!selected.length)return;
    setAdding(true);setError('');
    try{
      const frames=result.frames.filter(f=>selected.includes(f));
      if(onAdd){
        const samples=frames.map(({blob,capture:{motion:_,...capture}})=>({blob,capture}));
        const take=result.frames[0].capture.motion;
        if(motion&&take) Object.assign(samples[0].capture,{motion:take});
        await onAdd(samples,motion?result.clip:undefined,label=>setProgress({label,value:0}));
      } else if(frames.length===1)save(frames[0].blob,nameFor(frames[0],0));
      else{
        const {zipSync}=await import('fflate');
        const entries=await Promise.all(frames.map(async(f,i)=>[nameFor(f,i),new Uint8Array(await f.blob.arrayBuffer())]));
        const bytes=zipSync(Object.fromEntries(entries),{level:0});
        save(new Blob([bytes.buffer as ArrayBuffer],{type:'application/zip'}),'video-portraits.zip');
      }
    } catch(e){setError(e instanceof Error?e.message:'Could not save these frames. Try again.');}
    finally{setAdding(false);setProgress(undefined);}
  }
  if(remaining<1 && !result)return <p className="vp">This reference set already has 30 photos. Remove a photo to add video frames.</p>;
  return <section className="vp" aria-label="Video portraits">
    {!result&&<>
      <input ref={input} type="file" accept="video/*,.mov,.m4v,.mkv" hidden aria-label="Choose a video" disabled={busy}
        onChange={e=>{if(e.target.files?.[0])change(e.target.files[0]);e.target.value='';}}/>
      {!file?<button type="button" className="vp-drop" disabled={busy} onClick={()=>input.current?.click()}
        onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files[0])change(e.dataTransfer.files[0]);}}>
        <Upload size={22}/><strong>Choose a video or drop it here</strong>
        <small>For best results, face the camera, turn slowly to both sides and change expression.</small>
      </button>:<>
        <div className="vp-row"><Film size={17}/><strong className="vp-name">{file.name}</strong>
          <button type="button" disabled={busy} aria-label="Remove video" onClick={()=>change()}><X size={18}/></button>
        </div>
        {url&&<video src={url} controls playsInline muted preload="metadata"/>}
      </>}
      <label className="vp-row"><span><strong>Frames to capture</strong>
        <small>Up to {remaining} distinct views · 2K JPEG</small></span>
        <input type="number" min={1} max={remaining} step={1} value={count} aria-label="Frames to capture" disabled={busy} onChange={e=>setCount(e.target.value)}/>
      </label>
      <p>{onAdd?'Use 4–10 seconds of continuous footage to save movement. ':''}Studio ranks sharpness, light, facial angles and expressions on this device. It adjusts skin detail and exposure without reshaping the face.</p>
      {!progress&&<button type="button" className="vp-action" disabled={!file||!valid||busy} onClick={scan}>
        <ScanFace size={19}/>Find and enhance {valid?count:''} {+count===1?'frame':'frames'}</button>}
    </>}
    {result&&<>
      <div className="vp-row"><span><strong>{selected.length} of {result.frames.length} selected</strong>
        <small>{result.width} × {result.height} · Enhanced JPEG</small></span>
        <button type="button" className="vp-link" disabled={busy} onClick={()=>change(file)}>Adjust count</button>
      </div>
      {result.frames.length<+count&&<p>Found {result.frames.length} distinct, usable {result.frames.length===1?'view':'views'}. Similar or unclear frames were skipped.</p>}
      <div className="vp-grid">{result.frames.map((f,i)=><Tile key={i} index={i} frame={f} blocked={!!busy} selected={selected.includes(f)}
        toggle={()=>setSelected(prev=>prev.includes(f)?prev.filter(t=>t!==f):[...prev,f])}/>)}</div>
      {onAdd&&result.frames[0].capture.motion&&<>
        <label className="vp-motion"><input type="checkbox" checked={motion} disabled={busy} onChange={e=>setMotion(e.target.checked)}/>
          <span><strong>Keep movement and expression cues</strong>
            <small>{clipUrl?'Save this silent excerpt for Copy a movement. ':''}Future videos can follow the recorded gestures.</small></span>
        </label>
        {motion&&clipUrl&&<video controls playsInline muted src={clipUrl} aria-label="Silent motion sample"/>}
      </>}
      {result.note&&<p>{result.note}</p>}
      {onAdd&&<p>Confirm every selection shows the same person. Selected photos and any enabled clip go to your workspace. Each photo uses Studio’s usual identity check, which may cost credits.</p>}
      <button type="button" className="vp-action" disabled={!!busy||!selected.length||selected.length>remaining} onClick={finish}>
        {onAdd?<Check size={18}/>:<Download size={18}/>}{onAdd?'Check and add '+selected.length+' to persona':selected.length===1?'Download JPEG':'Download '+selected.length+' as ZIP'}
      </button>
    </>}
    {progress&&<div role="status" className="vp-progress">
      <div className="vp-row"><LoaderCircle size={18} className="animate-spin"/><span>{progress.label}</span>
        {!adding&&<button className="vp-link" type="button" onClick={()=>ctrl.current?.abort()}>Cancel</button>}</div>
      {!adding&&<progress value={progress.value} max={1}/>}
    </div>}
    {!!error&&<p role="alert">{error}</p>}
  </section>;
}
