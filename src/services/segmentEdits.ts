import {editPlan} from '../../shared/videoEditPlan';
import {extractRange,spliceRanges,videoLength} from '../components/retakeVideo';

export function encodeVideo(blob:Blob){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(Error('Cannot read video.'));
    reader.readAsDataURL(blob);
  });
}

export async function loadClip(url:string){
  const r=await fetch(url);
  if(!r.ok)throw Error('Could not retrieve the clip. Check the video link.');
  return r.blob();
}

type Result={videoUrl:string;model:string;sceneImageUrl?:string;sceneVerified?:boolean};
type Request=Record<string,unknown>;
const partial=new Map<string,{expires:number;done:Result[]}>();

export async function editVideo(source:Blob,request:Request,submit:(r:Request)=>Promise<Result>,
  save:(b:Blob)=>Promise<string>,owner:string,progress:(s:string)=>void){
  const {sourceVideo, ...settings}=request;
  const id=String(settings.modelId);
  const measured=await videoLength(source);
  // A 29.97 fps export of 900 frames runs to 30.03 seconds.
  const length=measured>30&&measured<30.05?30:measured;
  const plan=editPlan(id,length);
  if(plan.length===1)return submit({...request,duration:plan[0].duration});
  const digest=await crypto.subtle.digest('SHA-256',await source.arrayBuffer());
  const key=JSON.stringify([owner,settings,Array.from(new Uint8Array(digest))]);
  for(const [k,v] of partial)if(v.expires<Date.now())partial.delete(k);
  const entry=partial.get(key)??{expires:Date.now()+3600000,done:[] as Result[]};
  partial.set(key,entry);
  const parts=[];
  try{
    for(const [i,p] of plan.entries()){
      progress('Editing part '+(i+1)+' of '+plan.length);
      if(!entry.done[i]){
        const clip=await extractRange(source,p.start,p.end,()=>{});
        const result=await submit({...settings,sourceVideo:await encodeVideo(clip),duration:p.duration,generateAudio:false,
          prompt:String(settings.prompt||'')+'\nContinuous shot, part '+(i+1)+' of '+plan.length+
          '. Original timeline '+p.start.toFixed(3)+' to '+p.end.toFixed(3)+' seconds. Keep motion, identity and styling consistent. No fades or transitions.'});
        entry.done.push(result);
      }
      parts.push({...p,clip:await loadClip(entry.done[i].videoUrl)});
    }
    const output=await spliceRanges(source,parts,n=>progress('Joining edits · '+Math.round(n*100)+'%'));
    progress('Saving edited video…');
    const videoUrl=await save(output);
    partial.delete(key);
    return {...entry.done[0],videoUrl};
  }catch(e){
    throw Error(entry.done.length+' of '+plan.length+' edits completed. Retry unchanged in this tab to reuse completed parts. '+(e instanceof Error?e.message:'Video edit failed.'));
  }
}
