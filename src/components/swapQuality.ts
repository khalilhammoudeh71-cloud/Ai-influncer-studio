export type SwapQuality='economy'|'balanced'|'premium';
export const limits={economy:1,balanced:2,premium:3};
export const maskEditors=['openai:gpt-image-2.6-flare','openai:gpt-image-2.6-sunburst','openai:gpt-image-2.5-flare','openai:gpt-image-2.5-sunburst'];
// Provisional cosine cutoff for the local YuNet/SFace pipeline, not a percentage.
export const retryBelow=.45;

export function swapPlan(primary:string,available:string[],quality:SwapQuality,masked:boolean){
  const models=[...new Set([primary,...maskEditors,'google:nano-banana-3'])].filter(id=>
    (id===primary||available.includes(id))&&(!masked||maskEditors.includes(id)));
  if(!models.length)return [];
  if(quality==='balanced')return models.slice(0,2);
  return Array.from({length:limits[quality]},(_,i)=>models[i%models.length]);
}

type Candidate={imageUrl:string;model:string};
export async function bestSwap(plan:string[],quality:SwapQuality,
    generate:(id:string)=>Promise<Candidate>,score?: (src:string)=>Promise<number>){
  if(!plan.length)throw Error('No compatible editor available.');
  let winner:Candidate|undefined,highest=-Infinity,attempts=0;
  for(const id of plan.slice(0,limits[quality])){
    attempts++;
    let candidate:Candidate;
    try{candidate=await generate(id)}
    catch(error){
      if(!winner)throw error;
      return {winner,attempts,warning:'Extra edit failed. Kept the best completed swap.'};
    }
    winner??=candidate;
    if(!score || quality==='economy')break;
    try{
      const similarity=await score(candidate.imageUrl);
      if(!Number.isFinite(similarity))throw Error();
      if(similarity>highest){highest=similarity;winner=candidate}
      if(quality==='balanced' && similarity>=retryBelow)break;
    }catch{
      return {winner,attempts,warning:'Could not check likeness. Stopped extra edits.'};
    }
  }
  return {winner:winner!,attempts,warning:''};
}
