import {createClient} from '@supabase/supabase-js';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {planSections,type Piece,type Section} from '../shared/continuity';
import {analyze,assemble,extract,anchor} from './videoAssembly';
import type {GenerationReservation} from './creditBilling';

export const FILM=Symbol('trusted video job');
export class ContinueVideo extends Error {}
export type State={pieces?:Piece[],done:number,pending?:{submission:any,reservation:GenerationReservation|null},rendered?:string};
type Project={length:number;sections:Section[];source:string;enhanced:boolean;obstructionPrepared?:boolean};
export function validateProject(request:any,user:string):Project{
  const {length,sections,source,enhanced}=request.project||{};
  if(request.requestMode!=='studio'||typeof request.modelId!=='string'||!/^wavespeed-v2v:[\w./:-]{1,180}$/.test(request.modelId)||
    typeof request.prompt!=='string'||!request.prompt.trim()||!Number.isFinite(length)||length<.5||length>30||
    !Array.isArray(sections)||!sections.length||sections.length>8||
    typeof source!=='string'||!source.startsWith(user+'/video/')||!/^[a-f0-9]{64}\.(mp4|mov|webm|mkv|quicktime|x-matroska)$/.test(source.slice(user.length+7)))
    throw Error('Invalid source or video edit settings.');
  let end=0;
  for(const s of sections){
    if(!Number.isFinite(s?.start)||!Number.isFinite(s?.end)||s.start<end||s.end>length+.001||s.end-s.start<.4999||
      (s.fix!=null&&typeof s.fix!=='string'))throw Error('Invalid edit range.');
    end=s.end;
  }
  return {length,sections,source,enhanced:enhanced===true,...(request.project.obstructionPrepared===true?{obstructionPrepared:true}:{})};
}

export function bucket(){
  const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw Error('Private video storage is unavailable.');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}).storage.from('workspace-media');
}
export async function videoProject(request:any,id:string,user:string,state:State,
  persist:(label:string,progress:number,current:State)=>Promise<void>,generate:(r:any)=>Promise<{status:number,payload:any}>,
  trusted:(url:string)=>boolean,storage=bucket(),retrieve:typeof fetch=fetch){
  const save=(label:string,n:number)=>persist(label,n,state);
  const project=validateProject(request,user);
  const base=user+'/video/'+id+'/';
  const folder=await mkdtemp(join(tmpdir(),'film-'));
  const file=(name:string)=>join(folder,name);
  const download=async(path:string,name:string)=>{
    const {data,error}=await storage.download(path);
    if(error||!data||data.size>180*1024*1024)throw Error('Cannot read the private video. Check the file and its size.');
    await writeFile(file(name),new Uint8Array(await data.arrayBuffer()));
  };
  const upload=async(name:string)=>{
    const {error}=await storage.upload(base+name,await readFile(file(name)),{contentType:name.endsWith('.jpg')?'image/jpeg':'video/mp4',upsert:true});
    if(error)throw Error('Could not save '+name+' in private storage. '+error.message);
  };
  const sign=async(name:string)=>{
    const {data,error}=await storage.createSignedUrl(base+name,604800);
    if(error||!data)throw Error('Could not open private edit.');
    return data.signedUrl;
  };
  try{
    if(!state.pieces){
      await save('Finding cut points',4);
      await download(project.source,'source');
      const motion=await analyze(file('source'));
      if(Math.abs(motion.length/10-project.length)>.16)throw Error('Video length changed. Use an MP4 up to 30 seconds.');
      state.pieces=planSections(request.modelId,project.sections,project.enhanced,motion);
      await save('Cut points ready',8);
    }
    const pieces=state.pieces,i=state.done,p=pieces[i];
    if(p){
      const stage='Editing part '+(i+1)+' of '+pieces.length;
      await save(stage,10+Math.floor(75*i/pieces.length));
      const part='input'+i+'.mp4',output='edited'+i+'.mp4';
      if(!state.rendered){
        if(!state.pending){
          await download(project.source,'source');
          await extract(file('source'),p,file(part));
          await upload(part);
        }
        const prev=pieces[i-1];
        let guide:string|undefined;
        if(prev&&!prev.scene&&Math.abs(prev.end-p.start-p.overlap)<.001){
          const name='anchor'+i+'.jpg';
          if(!state.pending){
            await download(base+'edited'+(i-1)+'.mp4','previous');
            await anchor(file('previous'),file(name));
            await upload(name);
          }
          guide=await sign(name);
        }
        const {project:discard,filmState:internal,...settings}=request;
        const response=await generate({...settings,sourceVideo:await sign(part),duration:p.duration,generateAudio:false,
          prompt:request.prompt+' '+(p.fix||'')+' Original timeline '+p.start.toFixed(2)+' to '+p.end.toFixed(2)+' seconds. Preserve identity, lighting, color, framing and motion across the cut. No fades.',
          [FILM]:{guide,state,save:()=>save(stage,10+Math.floor(75*i/pieces.length))}});
        if(response.status>=400||!response.payload?.videoUrl)throw Error(response.payload?.error||'Editing failed.');
        state.rendered=response.payload.videoUrl;
        delete state.pending;
        await save('Saving part '+(i+1),12+Math.floor(75*i/pieces.length));
      }
      if(!state.rendered||!trusted(state.rendered))throw Error('Unexpected video output host.');
      const res=await retrieve(state.rendered,{redirect:'error',signal:AbortSignal.timeout(45000)});
      if(!res.ok)throw Error('Unable to download completed edit. Retry this job.');
      await writeFile(file(output),new Uint8Array(await res.arrayBuffer()));
      await upload(output);
      state.done++;
      delete state.rendered;
      await save('Saved part '+state.done+' of '+pieces.length,10+Math.floor(75*state.done/pieces.length));
      throw new ContinueVideo();
    }
    await save('Joining clips and checking transitions',90);
    await download(project.source,'source');
    const files=[];
    for(const [j,part] of pieces.entries()){
      const name='edited'+j+'.mp4';
      await download(base+name,name);
      files.push({...part,file:file(name)});
    }
    const warnings=await assemble(file('source'),files,project.length,file('final.mp4'),request.modelId,
      project.obstructionPrepared ? request.strength : undefined);
    await upload('final.mp4');
    return {status:200,payload:{videoUrl:await sign('final.mp4'),model:request.modelId,warnings}};
  }finally{await rm(folder,{recursive:true,force:true})}
}
