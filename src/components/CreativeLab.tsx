import {useAgentBrief} from './AgentBrief';
import RepairSelection from './RepairSelection';
import {repairBoxes,type RepairBox,type RepairSuggestion} from '../../shared/repair';
import {useAutoEditor} from './StudioRouting';

import {useEffect,useRef,useState} from 'react';
import type {Persona} from '../types';
import {authFetch,virtualTryOn} from '../services/imageService';
import {editImageJob,studioVideoJob} from '../services/mediaJobService';
import {DEFAULT_VIDEO_MODEL_ID} from '../../shared/mediaDefaults';

import {directions,readMedia,photo,renderSequence} from './creativeMedia';
import {shelves} from './toolCatalog';

const button='btn-gold-primary px-4 py-3 disabled:opacity-40';
const field='block w-full mt-2 bg-[var(--bg-input)] border border-white/15 p-3 rounded-xl';
const base=(p:Persona)=>p.referenceImage||p.avatar||'';
export const labIds=['pose','scene','expression','repair','identity','continuity'];

export function PhotoInput({label,onPick,multiple=false,max=1280}:{label:string,onPick:(pics:string[])=>void,multiple?:boolean,max?:number}){
  const [error,fail]=useState('');
  const [busy,set]=useState(false);
  return <label className="block">{label}
    <input className={field} type="file" accept={'image/jpeg,image/webp,image/png'+(multiple?',video/*':'')} multiple={multiple} disabled={busy} onChange={async e=>{
      const files=Array.from(e.target.files||[]);e.target.value='';
      if(!files.length)return;
      set(true);fail('');
      try{
        if(files.reduce((a,f)=>a+(f.type.startsWith('video/')?3:1),0)>6)throw Error('Choose up to six photos or two clips.');
        const pics:string[]=[];
        for(const f of files)pics.push(...await readMedia(f,max));
        onPick(pics);
      }catch(err:any){fail(err.message)}finally{set(false)}
    }}/>
    {busy&&'Reading…'}{error&&<span role="alert" className="text-red-400">{error}</span>}
  </label>
}

type Task={boxes?:RepairBox[],tool:string,persona:Persona,source?:string,reference?:string,prompts:string[],label:string,clip?:string,disabled?:boolean};
export function RenderSet({boxes,tool,persona,source=base(persona),reference,prompts,label,clip,disabled}:Task){
  const soloProduct = tool === 'product-studio' && !reference;
  const role = tool==='scene' ? 'scene' : soloProduct ? 'product-only' : tool==='product-studio' ? 'product-presenter' : tool==='shoot' ? 'shoot' : undefined;
  const {model,label:editor,retry:retryEditors}=useAutoEditor(soloProduct ? 'product-only' : tool);
  const [results,show]=useState<string[]>([]),[video,play]=useState('');
  const [status,set]=useState(''),[error,fail]=useState('');
  const stop=useRef(false),running=useRef(false);
  useEffect(()=>()=>{stop.current=true},[]);
  const signature=useRef('');
  const config=JSON.stringify([model,source,reference,prompts,clip,boxes]);
  const resume=signature.current===config&&results.length>0&&(results.length<prompts.length||!!clip&&!video);
  async function renderPhoto(i:number,anchor?:string){
    set('Creating photo '+(i+1)+' of '+prompts.length+'…');
    const result=tool==='closet'&&reference ? await virtualTryOn(source,reference)
      : await editImageJob(soloProduct ? undefined : persona.id,source,prompts[i],model,reference||anchor,undefined,undefined,boxes?.length?{kind:"repair",boxes}:undefined,role,tool==='expression'||tool==='repair'?'review':undefined);
    return result.imageUrl;
  }
  async function run(retry?:number){
    if(running.current)return;
    running.current=true;stop.current=false;fail('');
    signature.current=config;
    if(!resume && retry===undefined){show([]);play('')}
    try{
      if(retry!==undefined){
        const replacement=await renderPhoto(retry,retry===0?undefined:results[0]);
        show(results.map((url,i)=>i===retry?replacement:url));
        return;
      }
      const done=await renderSequence(prompts,resume?results:[],()=>stop.current,renderPhoto,show);
      if(clip&&!stop.current){
        set('Creating video…');
        const result=await studioVideoJob(persona.id,{modelId:DEFAULT_VIDEO_MODEL_ID,sourceImage:done[0],prompt:clip,duration:5,resolution:'720p',aspectRatio:'9:16',generateAudio:true});
        play(result.videoUrl);
      }
    }catch(err:any){fail(err.message)}finally{running.current=false;set('')}
  }
  return <div className="space-y-3">
    {!source&&<p>Select a persona with a photo or supply a source image.</p>}
    <p className="text-xs opacity-80">{editor} · Uses credits for each photo{clip?' and a 5-second video':''}. Keep this tool open until finished.</p>
    {retryEditors && <button type="button" className="underline" onClick={retryEditors}>Retry loading editors</button>}
    <button type="button" className={button} disabled={disabled||!source||!!status||(!model&&tool!=='closet')} onClick={()=>run()}>{status||(resume?'Resume remaining work':label)}</button>
    {status&&(prompts.length>1||clip)&&<button type="button" className="ml-3 underline" onClick={()=>{stop.current=true;set('Stopping after this step…')}}>Stop after this step</button>}
    {error&&<p className="text-red-400" role="alert">{error}</p>}
    <div className={results.length>1?'grid grid-cols-2 gap-2':''}>{results.map((url,i)=><div key={i}><a href={url} target="_blank" rel="noopener noreferrer"><img className="rounded-xl max-h-96" alt={'Open result '+(i+1)} src={url}/></a>
      {tool==='shoot' && signature.current===config && <button type="button" className="mt-2 underline"
        disabled={!!status||disabled} onClick={()=>run(i)}>Retake photo {i+1}</button>}
    </div>)}</div>
    {video&&<video className="max-h-96" controls src={video}/>}
  </div>
}

export default function CreativeLab({id,persona,close}:{id:string,persona:Persona,close:()=>void}){
  const card=shelves.flatMap(s=>s.cards).find(c=>c[0]===id)!;
  const brief=useAgentBrief(id);
  const [src,source]=useState(base(persona)),[pics,images]=useState<string[]>([]);
  const [expression,choose]=useState('Joy'),[amount,level]=useState(50);
  const [text,write]=useState(['continuity','identity'].includes(id)?'':brief?.prompt || ''),[error,fail]=useState(''),[busy,set]=useState(false);
  const review=['identity','continuity','repair'].includes(id),series=id==='continuity',repair=id==='repair';
  const pair=['pose','scene','identity'].includes(id);
  const [boxes,setBoxes]=useState<RepairBox[]>([]);
  const [note,setNote]=useState('');
  const [suggestions,suggest]=useState<RepairSuggestion[]>([]);
  function reset(){suggest([]);fail('');write('');setBoxes([]);setNote('')}
  async function inspect(){
    set(true);fail('');if(!repair)reset();
    try{
      const inputs=series?pics:[await photo(src),...pics];
      const res=await authFetch('/api/creative-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:id,images:inputs,note:repair?text:undefined})});
      const data=await res.json();
      if(!res.ok||typeof data.report!=='string')throw Error(data.error||'Review failed.');
      if(repair){
        const areas=repairBoxes(data.boxes);
        suggest(data.suggestions||[]);
        setNote('');
        if(areas.length)setBoxes(areas);
        if(!areas.length&&!data.suggestions?.length)setNote('No area found. Describe the problem and check again, or drag to mark it yourself.');
        if(!areas.length||text.trim())return;
      }
      write(data.report);
    }catch(err:any){fail(err.message)}finally{set(false)}
  }
  const prompt=[directions[id as keyof typeof directions],id==='expression'?expression+' at '+amount+'% intensity (1% subtle, 100% dramatic).':'',text].join(' ');
  return <div className="mx-auto max-w-2xl space-y-4 pb-24 text-sm">
    <button className="btn-gold-secondary px-4 py-2" onClick={close}>← Back to tools</button>
    <h1 className="text-2xl font-semibold">{card[1]}</h1><p>{card[2]}</p>
    <fieldset disabled={busy} className="space-y-4">
      {!series&&<><PhotoInput label={id==='identity'?'Persona reference':'Starting photo'} onPick={p=>{source(p[0]);reset()}}/>
      {src&&repair?<RepairSelection src={src} boxes={boxes} change={setBoxes}/>:src&&<img className="rounded-xl h-36" src={src} alt="Starting photo"/>}</>}
      {(pair||series)&&<PhotoInput label={series?'Choose 2–6 photos or videos. Each video counts as three frames at 5%, 50% and 95%.':id==='pose'?'Pose reference':id==='scene'?'Scene reference':'Photo to check'} multiple={series} max={1024} onPick={p=>{images(p);reset()}}/>}
      <div className="flex flex-wrap gap-2">{pics.map((p,i)=><figure key={i}><img className="h-28 rounded-xl" src={p} alt={'Reference '+(i+1)}/><figcaption>{i+1}</figcaption></figure>)}</div>
      {id==='expression'&&<><label>Expression<select className={field} value={expression} onChange={e=>choose(e.target.value)}>{['Joy','Surprise','Curiosity','Confidence','Sadness','Anger','Fear','Calm'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="block">Intensity · {amount}%<input className="block w-full" type="range" min="1" max="100" value={amount} onChange={e=>level(+e.target.value)}/></label></>}
      {review&&<><p>AI feedback can miss details. Uses analysis credits.</p>
      <button className={button} disabled={series?pics.length<2:!src||pair&&!pics.length} onClick={inspect}>{busy?'Checking…':'Check now'}</button>
      {error&&<p role="alert" className="text-red-400">{error}</p>}</>}
      {repair&&suggestions.length>0&&<div className="space-y-2">
        <p>Check these areas. They may be natural. Select one to include it in your repair.</p>
        {suggestions.map(({label,box},i)=><button key={i} type="button" className="block min-h-11 rounded-xl border px-3" disabled={boxes.length>=8}
          onClick={()=>{
            setBoxes([...boxes,box]);
            suggest(suggestions.filter((_,index)=>index!==i));
            if(!text.trim())write('Correct only visible anatomical or rendering errors in the selected area ('+label+'). Preserve the original identity, expression and natural texture.');
          }}>+ {label}</button>)}
      </div>}
      {repair&&note&&!boxes.length&&<p role="status">{note}</p>}
      {review&&!repair?<p className="whitespace-pre-wrap">{text}</p>:<>
      <label className="block">{repair?'Describe the fix, then check or mark the area':'Extra direction (optional)'}<textarea rows={repair?6:2} className={field} value={text} onChange={e=>write(e.target.value)}/></label>
      <RenderSet boxes={repair?boxes:undefined} tool={id} persona={persona} source={src} reference={pics[0]} disabled={pair&&!pics.length||repair&&(!text.trim()||!boxes.length)} prompts={[prompt]} label={repair?'Apply corrections':'Generate photo'}/></>}
    </fieldset>
  </div>
}
