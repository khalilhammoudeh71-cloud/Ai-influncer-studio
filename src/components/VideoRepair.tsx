import {editPlan} from '../../shared/videoEditPlan';
import {useMode} from './StudioRouting';
import {videoEditor} from '../../shared/studioRouting';
import {useEffect,useRef,useState,useMemo} from 'react';
import {authFetch,type ModelInfo} from '../services/imageService';
import {singleVideoJob} from '../services/mediaJobService';
import {useStudioLibraryRecords} from '../services/studioLibraryService';
import {resolveWorkspaceValueFromStorage} from '../services/workspaceMediaService';
import {buildStudioLibrary} from '../utils/studioLibrary';
import type {Persona} from '../types';
import {ranges,type Finding} from '../../shared/videoRepair';
import {dataUrl,usePlayback} from './VideoRetake';
import {scanCopy,extractRange,spliceRanges} from './retakeVideo';

async function post(path:string,body:unknown){
  const res=await authFetch('/api/video-repair/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'Request failed.');
  return data;
}
async function download(url:string){
  const response=await fetch(await resolveWorkspaceValueFromStorage(url));
  if(!response.ok)throw Error('Cannot load clip. Check the link or upload the video.');
  return response.blob();
}
const gold='btn-gold-primary px-4 py-3 disabled:opacity-50';
const field='block rounded-xl border border-white/20 bg-[var(--bg-input)] p-3 w-full';
type Props={models:ModelInfo[],personas:Persona[],personaId?:string,close:()=>void};
export default function VideoRepair({models,personas,personaId,close}:Props){
  const {records,legacy}=useStudioLibraryRecords();
  const clips=useMemo(()=>buildStudioLibrary(personas,records,legacy).filter(i=>i.mediaType==='video'),[personas,records,legacy]);
  const [source,load]=useState<Blob>(),[output,save]=useState<Blob>();
  const original=usePlayback(source),result=usePlayback(output);
  const [duration,time]=useState(0),[model,choose]=useState('');
  const [issues,set]=useState<Finding[]>(),[selected,pick]=useState<number[]>([]);
  const [error,fail]=useState(''),[busy,status]=useState('');
  const [urls,cache]=useState<Record<string,string>>({});
  const [quote,price]=useState<{key:string,scan:number,repair:number}>();
  const [quoteError,warn]=useState('');
  const player=useRef<HTMLVideoElement>(null),edited=useRef<HTMLVideoElement>(null),until=useRef(0);
  const routing=useMode();
  const modelId=model||videoEditor(models,routing)?.id||models[0]?.id;
  const jobs=ranges((issues||[]).filter((_,i)=>selected.includes(i)),duration).flatMap(j=>editPlan(modelId||'',j.end-j.start,j.start).map(part=>({...j,...part})));
  const key=(j:typeof jobs[number])=>JSON.stringify([modelId,j]);
  const remaining=jobs.filter(j=>!urls[key(j)]);
  const request=JSON.stringify({modelId,lengths:remaining.map(j=>j.duration)});
  const estimate=quote?.key===request?quote:null;
  const valid=duration>=.5&&duration<=30;
  useEffect(()=>{
    if(!valid||!modelId||busy)return;
    let active=true;
    warn('');price(undefined);
    post('estimate',JSON.parse(request)).then(d=>{if(active)price({...d,key:request})})
      .catch(e=>{if(active)warn(e.message)});
    return ()=>{active=false};
  },[request,valid,modelId,!!busy]);
  function reset(file:Blob){
    warn('');time(0);load(file);save(undefined);cache({});fail('');set(undefined);pick([]);until.current=0;
  }
  async function perform(label:string,action:()=>Promise<void>){
    if(busy)return;
    fail('');status(label);
    try{await action()}catch(e:any){fail(e.message)}finally{status('')}
  }
  async function scan(){
    const copy=await scanCopy(source!);
    status('Checking for glitches…');
    const data=await post('scan',{duration,data:(await dataUrl(copy)).split(',')[1]});
    set(data.issues);pick(data.issues.map((_:Finding,i:number)=>i));
  }
  const cancel=useRef(false);
  useEffect(()=>()=>{cancel.current=true},[]);
  async function repair(){
    cancel.current=false;
    const parts=[];
    for(const [i,j] of jobs.entries()){
      if(cancel.current)return;
      status('Repairing section '+(i+1)+' of '+jobs.length+'…');
      let url=urls[key(j)];
      if(!url){
        const clip=await extractRange(source!,j.start,j.end,()=>{});
        if(cancel.current)return;
        const response=await singleVideoJob(personaId,{modelId,sourceVideo:await dataUrl(clip),duration:j.duration,strength:.55,
          prompt:'Repair visible defects only. Keep framing, facial appearance, clothes, lighting, motion and boundary poses consistent. Clip starts at '+j.start.toFixed(2)+'s on the original timeline. Corrections use original timestamps. '+j.fix});
        url=response.videoUrl;
        cache(prev=>({...prev,[key(j)]:url}));
      }
      const clip=await download(url);
      parts.push({...j,clip});
    }
    if(!cancel.current)save(await spliceRanges(source!,parts,n=>status('Joining edits · '+Math.round(n*100)+'%')));
  }
  function preview(start:number,end:number){
    until.current=end;
    for(const video of [player.current,edited.current])if(video){
      video.currentTime=start;void video.play().catch(()=>fail('Press play to preview.'));
    }
  }
  return <section className="mx-auto max-w-3xl space-y-4 pb-24 text-sm">
    <button className="btn-gold-secondary px-4 py-2" disabled={!!busy} onClick={close}>← Back to tools</button>
    <h1 className="text-2xl font-semibold">Smart Video Repair</h1>
    <p>Check a clip up to 30 seconds for visual glitches and possible speech timing issues. Your original stays intact.</p>
    <fieldset disabled={!!busy} className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <input aria-label="Upload video" type="file" accept="video/*" className={field} onChange={e=>{const f=e.target.files?.[0];if(f)reset(f);e.target.value=''}}/>
        <select className={field} aria-label="Choose video from library" value="" onChange={e=>{
          const item=clips[+e.target.value];void perform('Loading clip…',async()=>reset(await download(item.url)));
        }}><option value="" disabled>{clips.length?'Choose from Library':'No videos in Library'}</option>
        {clips.map((item,i)=><option key={i} value={i}>{i+1} · {item.personaName} · {item.prompt?.slice(0,50)}</option>)}</select>
      </div>
      {original&&<div className={result?'grid grid-cols-2 gap-2':''}>
        <div>Original<video className="w-full max-h-80" controls playsInline src={original} ref={player}
          onError={()=>fail('Cannot play this file. Try an MP4.')} onLoadedMetadata={e=>time(e.currentTarget.duration>30&&e.currentTarget.duration<30.05?30:e.currentTarget.duration)}
          onTimeUpdate={e=>{if(until.current&&e.currentTarget.currentTime>=until.current){until.current=0;e.currentTarget.pause();edited.current?.pause()}}}/></div>
        {result&&<div>Repaired<video className="w-full max-h-80" controls playsInline muted ref={edited} src={result}/></div>}
      </div>}
      {result&&<div className="flex gap-4"><button onClick={()=>preview(0,duration)}>Play together</button><a className="underline" href={result} download="repaired.mp4">Download repaired MP4</a></div>}
      {!!duration&&!valid&&<p role="alert">Choose a clip between 0.5 and 30 seconds.</p>}
      {valid&&!modelId&&<p>No video editing model available.</p>}
      {valid&&modelId&&!issues&&<>
        <p>The scan sends a compressed copy with audio when available. Sampling at six frames per second can miss brief glitches.</p>
        <button className={gold} disabled={!estimate} onClick={()=>perform('Preparing scan…',scan)}>Scan video {estimate?'· '+estimate.scan+' credits':''}</button>
      </>}
      {issues?.length===0&&<p>No clear issues found in the sampled video.</p>}
      {!!issues?.length&&<>
        <div className="flex justify-between"><strong>{issues.length} possible issues</strong><button className="underline" onClick={()=>pick(selected.length===issues.length?[]:issues.map((_,i)=>i))}>{selected.length===issues.length?'Clear selection':'Select all'}</button></div>
        {issues.map((item,i)=><div key={i} className="space-y-2 border border-white/15 rounded-xl p-4">
          <button className="text-amber-300" onClick={()=>preview(Math.max(0,item.start-.5),item.end+.5)}>▶ {item.start.toFixed(2)} – {item.end.toFixed(2)}s</button>
          <label className="block"><input type="checkbox" checked={selected.includes(i)} onChange={e=>pick(e.target.checked?[...selected,i]:selected.filter(n=>n!==i))}/> {item.issue}</label>
          <textarea className={field} aria-label={'Correction '+(i+1)} maxLength={480} value={item.fix} onChange={e=>set(issues.map((x,k)=>i===k?{...x,fix:e.target.value}:x))}/>
        </div>)}
        <select className={field} aria-label="Repair model" value={modelId} onChange={e=>choose(e.target.value)}>{models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <p>{jobs.length} parts after merging overlaps and applying model limits. Only selected sections with a short margin go to the editor. Original audio is preserved. Mouth timing fixes are approximate.</p>
        <p>{estimate?'Estimated cost · '+estimate.repair+' credits for '+remaining.length+' new edits. Completed edits are reused.':'Checking cost…'}</p>
        <button className={gold} disabled={!estimate||!jobs.length||selected.some(i=>!issues[i].fix.trim())} onClick={()=>perform('Preparing edits…',repair)}>
          {!remaining.length&&jobs.length?'Export again':selected.length===issues.length?'Repair all':'Repair selected'}</button>
      </>}
    </fieldset>
    {busy&&<p role="status">{busy} {issues&&jobs.length>1&&<button className="ml-3 underline" onClick={()=>{cancel.current=true}}>Stop after this section</button>}</p>}
    {(error||quoteError)&&<p role="alert" className="text-red-400">{error||quoteError}</p>}
  </section>
}
