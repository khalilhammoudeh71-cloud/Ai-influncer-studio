import {useAgentVideo} from './AgentBrief';
import {Continuity} from './Continuity';
import {useMode} from './StudioRouting';
import {videoEditor} from '../../shared/studioRouting';
import React,{useState,useRef,useEffect} from 'react';
import {queueEdit} from '../services/mediaJobService';
import type {ModelInfo} from '../services/imageService';
import {extractRange,spliceRange,checkRange} from './retakeVideo';

export function usePlayback(file?:Blob){
  const [url,set]=useState('');
  useEffect(()=>{
    if(!file){set('');return;}
    const src=URL.createObjectURL(file);
    set(src);
    return ()=>URL.revokeObjectURL(src);
  },[file]);
  return url;
}
export function dataUrl(file:Blob){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(new Error('Cannot read the selected clip.'));
    reader.readAsDataURL(file);
  });
}

export default function VideoRetake({models,personaId,close}:{models:ModelInfo[];personaId?:string;close:()=>void}){
  const [enhanced,setEnhanced]=useState(false);
  const [output,setOutput]=useState<Blob>();
  const brief=useAgentVideo('video-retake','retake.mp4',output);
  const [source,setSource]=useState<Blob | undefined>(brief.source),[replacement,setReplacement]=useState<Blob>();
  const [start,setStart]=useState(0),[end,setEnd]=useState(0),[duration,setDuration]=useState(0);
  const [prompt,setPrompt]=useState(brief.prompt),[model,setModel]=useState(''),[local,setLocal]=useState(false);
  const [busy,setBusy]=useState(''),[error,setError]=useState(''),[generated,setGenerated]=useState('');
  const player=useRef<HTMLVideoElement>(null),previewing=useRef(false),lock=useRef(false);
  const original=usePlayback(source),result=usePlayback(output);
  const routing=useMode();
  const selected=models.find(m=>m.id===model)??videoEditor(models,routing)??models[0];
  const reset=()=>{setOutput(undefined);setError('');setGenerated('');previewing.current=false;};
  const load=(file:Blob)=>{reset();setDuration(0);setReplacement(undefined);setSource(file);};
  async function sample(){
    setBusy('Loading sample…');
    try {
      const get=async (path:string)=>{const r=await fetch(path);if(!r.ok)throw new Error();return r.blob();};
      const [a,b]=await Promise.all([get('/demo-assets/showcase-1.mp4'),get('/demo-assets/showcase-3.mp4')]);
      load(a);setLocal(true);setReplacement(b);
    } catch {setError('Could not load sample clips.');} finally {setBusy('');}
  }
  async function run(retry=false){
    if(lock.current||!source)return;
    lock.current=true;
    setError('');setOutput(undefined);
    const progress=(stage:string)=>(n:number)=>setBusy(stage+' '+Math.round(n*100)+'%');
    try {
      checkRange(start,end,duration);
      if(end-start>30.001)throw Error('Select up to 30 seconds for a retake.');
      let clip=replacement;
      if(!local){
        let url=generated;
        if(!retry){
          if(!selected||!prompt.trim())throw new Error('Choose an edit model and describe the change.');
          const response=await queueEdit(personaId,source,{modelId:selected.id,strength:.7,enhanced,prompt:prompt.trim()},setBusy,[{start,end}]);
          url=response.videoUrl;
          setGenerated(url);
        }
        setBusy('Loading edited video…');
        const response=await fetch(url);
        if(!response.ok)throw new Error('Could not retrieve the generated clip. Download it and use Replace with clip.');
        setOutput(await response.blob());return;
      }
      if(!clip)throw new Error('Choose a replacement clip.');
      setBusy('Exporting…');
      setOutput(await spliceRange(source,clip,start,end,progress('Exporting')));
    } catch(e){setError(e instanceof Error?e.message:'Could not finish the retake.');}
    finally {lock.current=false;setBusy('');}
  }
  const field='w-full rounded-xl border border-white/15 bg-[var(--bg-input)] p-3';
  const button='btn-gold-primary rounded-xl px-4 py-3 disabled:opacity-50';
  return <div className="mx-auto max-w-3xl space-y-4 pb-24 text-sm">
    <button disabled={!!busy} onClick={close}>← Back to tools</button>
    <h1 className="text-2xl font-semibold">Video Retake</h1>
    <p>Replace one section of a video. The export keeps the original audio and timing.</p>
    <fieldset disabled={!!busy} className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center gap-4">
        <label>Original video<input type="file" accept="video/*" className="block mt-2 max-w-full" onChange={e=>{const f=e.target.files?.[0];if(f)load(f);e.target.value='';}}/></label>
        <button className="underline" onClick={sample}>Try sample clips · free</button>
      </div>
      {original&&<video key={original} className="w-full max-h-[38vh] bg-black rounded-xl" controls playsInline ref={player} src={original}
        onError={()=>setError('Unable to play this file. Try an H.264 MP4.')}
        onLoadedMetadata={e=>{const d=e.currentTarget.duration;if(!Number.isFinite(d))return;setDuration(d>30&&d<30.05?30:d);setStart(0);setEnd(Math.min(d,3));}}
        onTimeUpdate={e=>{if(previewing.current&&e.currentTarget.currentTime>=end){e.currentTarget.pause();previewing.current=false;}}} onPause={()=>{previewing.current=false;}}/>}
      {duration>0&&<>
        <div className="flex justify-between"><button className="underline" onClick={()=>{if(player.current){player.current.currentTime=start;previewing.current=true;void player.current.play();}}}>Play selection</button><strong>{(end-start).toFixed(2)} seconds</strong></div>
        <div className="relative h-2 bg-white/15 rounded-full"><div className="absolute h-full bg-[#e7c477] rounded-full" style={{left:start/duration*100+'%',width:(end-start)/duration*100+'%'}}/></div>
        {['Start','End'].map((label,i)=><label key={label} className="flex gap-3 items-center">
          <span className="w-24">{label} {(i?end:start).toFixed(2)}s</span>
          <input aria-label={label} className="flex-1 accent-[#e7c477]" type="range" step="0.01" min={0} max={duration} value={i?end:start} onChange={e=>{
            const v=Number(e.target.value);
            if((i?v-start:end-v)<0.5)return;
            reset();(i?setEnd:setStart)(v);if(player.current){player.current.pause();player.current.currentTime=v;}
          }}/></label>)}
        <div className="grid grid-cols-2 gap-2">{['AI retake','Replace with clip'].map((name,i)=><button key={name} aria-pressed={local===!!i} className={'rounded-xl p-3 '+(local===!!i?'bg-[#e7c477] text-black':'border border-white/20')} onClick={()=>{if(local!==!!i){reset();setLocal(!!i);}}}>{name}</button>)}</div>
        {local?<label className="block">Replacement video {replacement?'· loaded':''}<input className="block mt-2" type="file" accept="video/*" onChange={e=>{const f=e.target.files?.[0];if(f){reset();setReplacement(f);}e.target.value='';}}/></label>:<>
          <textarea aria-label="Retake instructions" placeholder="What should change during these seconds?" className={field} value={prompt} onChange={e=>{reset();setPrompt(e.target.value);}}/>
          {selected?<select aria-label="Video editing model" className={field} value={selected.id} onChange={e=>{reset();setModel(e.target.value);}}>{models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>:<p>No video editing model available. You can replace the section with a clip.</p>}
          <p>Studio stores the original privately. Only the selected section goes to the editor, without audio. <Continuity model={selected?.id||''} seconds={duration} sections={[{start,end}]} enabled={enhanced} change={v=>{reset();setEnhanced(v)}}/></p>
        </>}
        <p className="text-xs text-[var(--text-secondary)]">The replacement is cropped and retimed to fit, with a short blend at each cut. Local replacements require this tab to stay open.</p>
        {!generated&&<button className={button} disabled={local?!replacement:!selected||!prompt.trim()} onClick={()=>void run()}>{local?'Export MP4 · free':'Generate retake · uses credits'}</button>}
      </>}
    </fieldset>
    {busy&&<p role="status">{busy}</p>}
    {error&&<p role="alert" className="text-red-400">{error}</p>}
    {generated&&!busy&&<div className="flex gap-4"><a className="underline" href={generated} target="_blank" rel="noreferrer">Open edited video</a>{!result&&<button onClick={()=>void run(true)}>Retry export · free</button>}</div>}
    {result&&<><video controls playsInline className="w-full max-h-[42vh]" src={result}/><a className="inline-block underline" download="retake.mp4" href={result}>Download edited MP4</a></>}
  </div>;
}
