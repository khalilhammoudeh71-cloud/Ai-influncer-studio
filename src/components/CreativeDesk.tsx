import {useAgentBrief} from './AgentBrief';
import VideoPortraits from './VideoPortraits';
import {shootPrompt} from './photoDirections';
import {PhotoInput,RenderSet} from './CreativeLab';
import {directions} from './creativeMedia';
import PhotoWorkbench from './PhotoWorkbench';
import { useEffect, useRef, useState } from 'react';
import type { Persona, NavActions } from '../types';
import { accountStorageKey, getActiveStorageUserId } from '../utils/accountStorage';
import { shelves } from './toolCatalog';

const collections = { notes: 'Persona details', closet: 'Outfit', places: 'Location' };
type Collection = keyof typeof collections;
type Note = { group: Collection; name: string; text: string; image?:string };
export const deskIds = ['crop','shoot','day','look','frame','video-portraits','quote', ...Object.keys(collections)];
const field = 'block mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-input)] p-3';
const primary = 'btn-gold-primary px-4 py-3 disabled:opacity-50';
const secondary = 'btn-gold-secondary px-4 py-2 text-sm';

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function Frame() {
  const player = useRef<HTMLVideoElement>(null);
  const brief=useAgentBrief('frame');
  const [url, setUrl] = useState('');
  useEffect(()=>{
    const video=brief?.files.find(f=>f.type.startsWith('video/'));
    if(video)setUrl(URL.createObjectURL(video));
  },[brief]);
  const [ready, setReady] = useState(false);
  const [error, fail] = useState('');
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(()=>{
    const video=player.current;
    if(video)awaitFrame(video);
  },[url]);
  function awaitFrame(video:HTMLVideoElement){
    const presented=()=>{
      if(player.current===video&&!video.seeking&&video.readyState>=2)setReady(true);
    };
    if(typeof video.requestVideoFrameCallback==='function'){
      video.requestVideoFrameCallback(presented);
    }else{
      requestAnimationFrame(()=>requestAnimationFrame(presented));
    }
  }
  return <>
    <label>Choose a video from this device<input className={field} type="file" accept="video/*" onChange={e => {
      const file = e.target.files?.[0];
      if (file) { fail(''); setReady(false); setUrl(URL.createObjectURL(file)); }
    }}/></label>
    {url && <video key={url} controls playsInline preload="auto" className="max-h-[45vh] w-full" ref={player} src={url}
      onError={() => {setReady(false); fail('This browser could not play that file. Try an MP4 video.');}}
      onLoadedData={e=>{
        const video=e.currentTarget;
        // A cached first frame can arrive before a frame callback is attached.
        if(video.paused&&video.currentTime===0)video.currentTime=0;
        else awaitFrame(video);
      }}
      onSeeking={e=>{setReady(false);awaitFrame(e.currentTarget)}}
      onSeeked={e=>{
        const video=e.currentTarget;
        // Seeking to the same frame may not submit another frame to the compositor.
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          if(player.current===video&&!video.seeking&&video.readyState>=2)setReady(true);
        }));
      }}/>}
    {error && <p role="alert">{error}</p>}
    <button className={primary} disabled={!ready} onClick={() => {
      const video = player.current;
      if (!video || video.seeking || video.readyState<2) return;
      video.pause();
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return fail('Unable to save this frame.');
      ctx.drawImage(video,0,0);
      const name = 'frame-' + video.currentTime.toFixed(2) + '.png';
      canvas.toBlob(blob => {
        if(!blob)return fail('Unable to save this frame.');
        download(blob,name);
        brief?.result?.('Captured '+name+'.',new File([blob],name,{type:'image/png'}));
      });
    }}>Save current frame as PNG</button>
  </>;
}

function Quote() {
  const fields = ['Deliverables', 'Rate per item ($)', 'Extra revisions', 'Rate per revision ($)', 'Usage fee ($)'];
  const brief = useAgentBrief('quote');
  const text=brief?.prompt||'';
  const [values, set] = useState([
    text.match(/\b(\d+)\s+(?:videos?|posts?|items?|deliverables?|photos?|reels?)\b/i)?.[1]||'1',
    text.match(/\$(\d+(?:\.\d+)?)\s*(?:each|per (?:item|video|post|photo|reel))/i)?.[1]||'',
    text.match(/\b(\d+)\s+(?:extra )?revisions?\b/i)?.[1]||'0',
    text.match(/\$(\d+(?:\.\d+)?)\s*per revision/i)?.[1]||'',
    text.match(/\$(\d+(?:\.\d+)?)\s*(?:usage|licensing)/i)?.[1]||'',
  ]);
  const [items, rate, edits, revision, license] = values.map((v,i) => i === 0 || i === 2 ? Number(v) : Math.round(Number(v)*100));
  const total = (items*rate + edits*revision + license)/100;
  const lines = [items+' items × $'+(rate/100).toFixed(2), edits+' revisions × $'+(revision/100).toFixed(2), 'Usage fee $'+(license/100).toFixed(2), 'Total USD $'+total.toFixed(2)];
  const valid = values.every(v => Number(v) >= 0 && Number(v) <= 1000000) && items >= 1 && Number.isInteger(items) && Number.isInteger(edits);
  return <form className="space-y-4" onSubmit={e => {
    e.preventDefault();
    if (valid) brief?.result?.(lines.join('\n'));
    if (valid) download(new Blob([lines.join('\n')], {type:'text/plain'}), 'campaign-quote.txt');
  }}>
    <div className="grid grid-cols-2 gap-3">{fields.map((label,i) =>
      <label key={label}>{label}<input type="number" className={field} value={values[i]} required={i<2 || (i===3 && edits>0)} min={i===0?1:0} max={1000000} step={i===0||i===2?1:0.01} placeholder="0"
        onChange={e=>set(values.map((v,j)=>j===i?e.target.value:v))}/></label>)}</div>
    <output className="block text-xl">{valid ? lines[3] : 'Check quantities and prices.'}</output>
    <button className={primary} disabled={!valid}>Download quote</button>
  </form>;
}

const angles = ['Wide establishing shot','Full-length walking shot','Waist-up portrait','Close-up portrait','Over the shoulder','Candid side profile','Low camera angle','High camera angle','Detail of an accessory'];
const day = ['Morning, getting ready','Breakfast, candid portrait','Midday, arriving at the main event','Afternoon, a behind-the-scenes moment','Sunset, wide location shot','Night, winding down'];
const choices = [
  ['Camera','Phone selfie','35mm candid','85mm portrait','Disposable film camera'],
  ['Light','Soft window light','Direct flash','Warm side light','Neon rim light'],
  ['Time','Morning','Midday','Golden hour','Night'],
  ['Expression','Relaxed smile','Laughing','Thoughtful','Confident'],
];

type Props = { id:string; persona:Persona; nav:NavActions; close:()=>void };
export default function CreativeDesk({id, persona, nav, close}: Props) {
  const brief=useAgentBrief(id);
  const card = shelves.flatMap(s=>s.cards).find(c=>c[0]===id)!;
  const owner = getActiveStorageUserId();
  const key = owner && persona.id && persona.id !== 'empty' ? accountStorageKey('creative_notes_'+persona.id,owner) : null;
  const [notes, update] = useState<Note[]>(()=>{
    try { const data = JSON.parse(key && localStorage.getItem(key) || '[]'); return Array.isArray(data) ? data : []; }
    catch { return []; }
  });
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [text, setText] = useState(brief?.prompt.slice(0,400)||'');
  const [selected, select] = useState<Record<string,string>>({});
  const [image,pick]=useState('');
  const [scene, setScene] = useState(brief?.prompt.slice(0,350)||'');
  const [settings, adjust] = useState(choices.map(c=>c[1]));
  const collection = collections[id as Collection];
  const save = (next:Note[]) => {
    if (!key || getActiveStorageUserId() !== owner) return;
    try {
      localStorage.setItem(key,JSON.stringify(next));
      pick('');update(next); setError(''); setName(''); setText('');
    } catch { setError('Could not save. Check available browser storage.'); }
  };
  const review = (prompt:string) => {
    const brief = {kind:'image',title:card[1],description:card[2],prompt};
    nav.push({view:'create',subView:'image',params:Object.defineProperty({},'brief',{value:brief})});
  };
  const shots = id==='day' ? day : id==='shoot' ? angles : [settings.join(', ')];
  const prompts = shots.map((shot,i)=>{
    const brief = [scene.trim(), ...Object.values(selected).filter(Boolean)].join('. ');
    return id==='shoot' ? shootPrompt(brief,i) : [brief,shot].join('. ');
  });
  const refs=notes.filter(n=>n.image&&selected[n.group]===collections[n.group]+' — '+n.name+' — '+n.text);
  return <div className="mx-auto max-w-2xl space-y-5 pb-16 text-sm">
    <button className={secondary} onClick={close}>← Back to tools</button>
    <h1 className="text-2xl font-semibold">{card[1]}</h1>
    <p>{card[2]} {card[3]}</p>
    {id==='crop' ? <PhotoWorkbench/> : id==='video-portraits' ? <VideoPortraits/> : id==='frame' ? <Frame/> : id==='quote' ? <Quote/> : collection ? <>
      {!key ? <p>Select a persona first to save notes.</p> : <>
        <p>Saved for {persona.name} in this browser. Use these notes in Plan a photoshoot or A day in my life.</p>
        {id!=='notes'&&<><PhotoInput max={768} label={collection+' photo (optional)'} onPick={p=>pick(p[0])}/>{image&&<button onClick={()=>pick('')}><img className="h-28" src={image} alt="Preview"/>Remove photo</button>}</>}
        <label className="block">Name<input className={field} maxLength={60} value={name} onChange={e=>setName(e.target.value)}/></label>
        <label className="block">{collection} description<textarea className={field} maxLength={400} value={text} onChange={e=>setText(e.target.value)}/></label>
        <button className={primary} disabled={!name.trim()||(!text.trim()&&!image)} onClick={()=>{
          if(notes.some(n=>n.group===id && n.name===name.trim())) return setError('Choose another name for this entry.');
          save([...notes,{group:id as Collection,name:name.trim(),image,text:text.trim()||name.trim()}]);
        }}>Save entry</button>
        {error && <p role="alert">{error}</p>}
        {notes.filter(n=>n.group===id).map(n=><div key={n.name} className="space-y-2 border-t border-[var(--border-default)] pt-3 break-words">
          {n.image&&<><img className="rounded-xl h-40" src={n.image} alt={n.name}/><RenderSet tool={id} persona={persona} reference={n.image} prompts={[(id==='closet'?directions.closet:directions.scene)+' '+n.text]} label={id==='closet'?'Try on outfit':'Place persona here'}/></>}
          <strong>{n.name}</strong><p>{n.text}</p>
          <button className={secondary} onClick={()=>review(n.text)}>Use text in Image Studio</button>
          <button className="ml-4 underline" onClick={()=>{if(window.confirm('Remove this saved entry?')) save(notes.filter(x=>x!==n));}}>Remove</button>
        </div>)}
      </>}
    </> : <>
      <label className="block">Describe the scene<input className={field} value={scene} maxLength={350} placeholder="A rooftop dinner in Paris" onChange={e=>setScene(e.target.value)}/></label>
      {id==='look' && <div className="grid grid-cols-2 gap-3">{choices.map(([label,...options],i)=><label key={label}>{label}
        <select className={field} value={settings[i]} onChange={e=>adjust(settings.map((v,j)=>i===j?e.target.value:v))}>{options.map(o=><option key={o}>{o}</option>)}</select>
      </label>)}</div>}
      {Object.entries(collections).map(([group,label])=>{
        const options = notes.filter(n=>n.group===group);
        return options.length ? <label className="block" key={group}>{label} · {persona.name}
          <select className={field} onChange={e=>select({...selected,[group]:e.target.value})}><option value="">None</option>{options.map(o=><option key={o.name} value={label+' — '+o.name+' — '+o.text}>{o.name}</option>)}</select>
        </label> : null;
      })}
      {id!=='look'&&<>
        {refs.map(n=><img key={n.group} src={n.image} alt={n.name} className="inline h-24 rounded-lg mr-2"/>)}
        {refs.length>1&&<p>Choose one visual reference at a time. Both descriptions are included in individual prompts.</p>}
        <RenderSet tool={id} disabled={refs.length>1} persona={persona} reference={refs[0]?.image} prompts={prompts.map((p,i)=>['Single photograph. Preserve the person from image one across this shoot.',refs.length?(refs[0].group==='closet'?directions.closet:directions.scene):i?id==='shoot'?'Use image two for clothing and location only. Reframe independently.':'Match styling and continuity of image two.':'',p].join(' '))} label={'Generate all '+prompts.length+' photos'}/>
      </>}
      <p>Or review a single text prompt in Image Studio.</p>
      {shots.map((shot,i)=><button key={shot} className="block w-full text-left p-4 rounded-xl border border-[var(--border-default)] hover:border-[var(--accent-primary)]" disabled={!scene.trim()} onClick={()=>review(prompts[i])}>{shot} →</button>)}
      <button className={secondary} disabled={!scene.trim()} onClick={()=>download(new Blob([prompts.join('\n\n')],{type:'text/plain'}),'shot-list.txt')}>Download shot list</button>
    </>}
  </div>;
}
