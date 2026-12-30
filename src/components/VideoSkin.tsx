import {useAgentVideo} from './AgentBrief';
import {useEffect,useRef,useState} from 'react';
import type {Persona} from '../types';
import type {SkinArea} from './photoEdits';
import {usePlayback} from './VideoRetake';
import {createFilter,enhanceVideo} from './videoSkinEngine';
import {useStudioLibraryRecords} from '../services/studioLibraryService';
import {resolveWorkspaceValueFromStorage} from '../services/workspaceMediaService';
import {buildStudioLibrary} from '../utils/studioLibrary';

const field='rounded-xl border border-white/15 p-3 w-full bg-[var(--bg-input)]';
const options:SkinArea[]=['Face & body','Body','Face'];
export default function VideoSkin({personas,close}:{personas:Persona[],close:()=>void}){
  const {records,legacy}=useStudioLibraryRecords();
  const clips=buildStudioLibrary(personas,records,legacy).filter(i=>i.mediaType==='video');
  const [output,save]=useState<Blob>();
  const brief=useAgentVideo('video-skin','enhanced-skin.mp4',output);
  const [file,setFile]=useState<Blob | undefined>(brief.source);
  const original=usePlayback(file),result=usePlayback(output);
  const [area,select]=useState<SkinArea>('Face & body'),[amount,adjust]=useState(50);
  const [busy,status]=useState(''),[error,fail]=useState(''),[preview,show]=useState('');
  const video=useRef<HTMLVideoElement>(null),abort=useRef<AbortController|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>()=>abort.current?.abort(),[]);
  function reset(){save(undefined);show('');fail('')}
  function load(blob:Blob){reset();setFile(blob)}
  async function run(label:string,task:(signal:AbortSignal)=>Promise<void>){
    if(abort.current)return;
    const controller=new AbortController();abort.current=controller;
    status(label);fail('');video.current?.pause();
    try{await task(controller.signal)}
    catch(e:any){if(!controller.signal.aborted)fail(e.message||'Could not process this clip. Try a shorter MP4.')}
    finally{abort.current=null;status('')}
  }
  async function inspect(highlight:boolean,signal:AbortSignal){
    const v=video.current!;
    if(!v.videoWidth||v.readyState<2)throw Error('Wait for the video to load.');
    const filter=await createFilter(area,amount/100);
    try{
      signal.throwIfAborted();
      const w=v.videoWidth,h=v.videoHeight;
      const frame=filter.process(w,h,0,ctx=>ctx.drawImage(v,0,0,w,h),highlight);
      const target=canvas.current!;
      target.width=w;target.height=h;target.getContext('2d')!.drawImage(frame,0,0);
      show((highlight?'Selected skin in teal':'Enhanced frame')+' · '+v.currentTime.toFixed(2)+'s');
      if(!filter.detected())fail('No skin detected here. Try another frame or area.');
    }finally{filter.close()}
  }
  return <section className="mx-auto max-w-3xl pb-24 space-y-4 text-sm">
    <button className="btn-gold-secondary px-4 py-2" onClick={close}>← Back to tools</button>
    <h1 className="text-2xl font-semibold">Video Skin Enhancer</h1>
    <p>Soften uneven texture across visible skin while keeping fine detail. Runs on this device · 0 credits.</p>
    <fieldset className="space-y-4" disabled={!!busy}>
      <div className="grid sm:grid-cols-2 gap-3">
        <input className={field} type="file" aria-label="Upload video" accept="video/*" onChange={e=>{
          const f=e.target.files?.[0];if(f)load(f);e.target.value='';
        }}/>
        <select className={field} aria-label="Choose video from library" value="" onChange={e=>{
          const item=clips[Number(e.target.value)];
          void run('Loading clip…',async signal=>{
            const response=await fetch(await resolveWorkspaceValueFromStorage(item.url),{signal});
            if(!response.ok)throw Error('Could not load this clip. Try uploading it.');
            load(await response.blob());
          });
        }}><option value="" disabled>{clips.length?'Choose from Library':'No videos in Library'}</option>
        {clips.map((c,i)=><option value={i} key={i}>{i+1} · {c.personaName} · {c.prompt?.slice(0,50)}</option>)}</select>
      </div>
      <div className="grid grid-cols-3 gap-2">{options.map(a=><button key={a} aria-pressed={area===a}
        className={'rounded-xl py-3 '+(area===a?'bg-[#e7c477] text-black font-semibold':'border border-white/20')}
        onClick={()=>{reset();select(a)}}>{a==='Face & body'?a:a+' only'}</button>)}</div>
      <p className="text-xs opacity-80">{area==='Face'?'Facial skin only.':'Includes visible neck, chest, back, arms, hands, legs and feet.'} Applies to all detected people.</p>
      <label className="block">Smoothing · {amount}%
        <input className="block mt-2 w-full accent-[#e7c477]" type="range" min="1" max="100" value={amount} onChange={e=>{reset();adjust(+e.target.value)}}/>
      </label>
      {original&&<>
        <div className={preview||result?'grid grid-cols-2 gap-3':''}>
          <div>Original<video className="w-full max-h-80" ref={video} playsInline controls src={original} onError={()=>fail('Cannot play this clip. Try H.264 MP4.')}/></div>
          <div hidden={!preview}>{preview}<canvas ref={canvas} className="w-full max-h-80 object-contain"/></div>
          {preview&&result&&<button className="underline" onClick={()=>show('')}>Back to enhanced video</button>}
          {result&&!preview&&<div>Enhanced<video className="w-full max-h-80" controls playsInline src={result}/></div>}
        </div>
        <p>Pause on a frame to check coverage. Detection can miss small areas or fast movement.</p>
        <div className="flex flex-wrap gap-2">{['Show skin areas','Preview smoothing'].map((label,i)=><button key={label} className="btn-gold-secondary px-3 py-2" onClick={()=>{void run('Checking frame…',signal=>inspect(!i,signal))}}>{label}</button>)}</div>
        <p className="text-xs opacity-80">Export re-encodes video and keeps the main audio track. Use short clips for best performance.</p>
        {result?<a className="btn-gold-primary inline-block px-5 py-3" href={result} download="enhanced-skin.mp4">Download enhanced MP4</a>:
        <button className="btn-gold-primary px-5 py-3" onClick={()=>{show('');void run('Loading skin model…',async signal=>{
          const out=await enhanceVideo(file!,area,amount/100,n=>status('Enhancing video · '+Math.round(n*100)+'%'),signal);
          if(!signal.aborted)save(out);
        })}}>Enhance full video</button>}
      </>}
    </fieldset>
    {busy&&<div role="status">{busy} <button className="ml-2 underline" onClick={()=>abort.current?.abort()}>Cancel</button></div>}
    {error&&<p role="alert" className="text-red-400">{error}</p>}
  </section>
}
