export type CheckMode='auto'|'review'|'defer';
export type CheckPlan={reference?:string;mode?:CheckMode;prompt?:string};

export function portraitPlan(request:Record<string,unknown>):CheckPlan {
  const {sourceImage,additionalImage,referenceImage,referenceRole,identityLock,maskImage,photoFrame}=request;
  if(identityLock===false || request.isDuoShoot || request.isCreatorSolo || referenceRole==='product-only' || referenceRole==='group')return {};
  const input=referenceRole==='face-only'?additionalImage:sourceImage||referenceImage;
  const reference=typeof input==='string'?input:undefined;
  const frame=(photoFrame as {kind?:string}|undefined)?.kind;
  const prompt=[request.prompt,request.additionalInstructions,request.chatPrompt].filter(Boolean).join(' ');
  const protectedEdit=maskImage || frame==='repair' || frame==='extend' || frame==='face';
  return {reference,prompt,mode:protectedEdit?'review':'auto'};
}

// Changes to the face itself must not be undone by a reference overlay.
export function canCorrect({mode,prompt=''}:CheckPlan){
  return (!mode||mode==='auto') && !/EXPRESSION REQUEST:|CAMERA ANGLE:|\b(smiling|laughing|crying|winking|grinning|profile view|side profile|full profile|profile shot|looking away|eyes closed|closed eyes|open mouth|age progression|makeup|face paint|eye color|facial hair|change the pose|turn (?:the |their |her |his )?head|skin retouch|change (?:the |their |her |his )?(?:face|expression|gaze|age|eyes|smile))\b/i.test(prompt);
}

type Assessment={url:string;score:number;corrected:boolean};
type Analyze=(url:string,reference:string,correct:boolean)=>Promise<Assessment>;
async function analyze(url:string,reference:string,correct:boolean){
  const {checkPortrait}=await import('../components/groupCorrection');
  const resolve=async(value:string)=>value.startsWith('supabase-media://')
    ? (await import('./workspaceMediaService')).resolvePortraitUrl(value) : value;
  return checkPortrait(await resolve(url),await resolve(reference),correct);
}

// Serialize on-device inference for batches. Never send another generation
// request or retain reference vectors across users.
let pending=Promise.resolve();
export async function assessImage(url:string,plan:CheckPlan,run:Analyze=analyze){
  const ref=plan.reference;
  if(!ref||!url||ref===url||plan.mode==='defer')return {url,status:'skipped' as const};
  const work=pending.then(async()=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      return await Promise.race([run(url,ref,canCorrect(plan)),new Promise<never>((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Portrait check timed out')),20000);
      })]);
    }finally{clearTimeout(timer)}
  });
  pending=work.then(()=>{},()=>{});
  try{
    const {url:output,score,corrected}=await work;
    if(!Number.isFinite(score))throw Error('Invalid score');
    if(corrected && canCorrect(plan) && score>=.90 && output && output!==url)
      return {url:output,status:'corrected' as const,score};
    return {url,status:score>=.90?'passed' as const:'review' as const,score};
  }catch{
    return {url,status:'unavailable' as const};
  }
}

export async function checkedImage(url:string,plan:CheckPlan){
  if(typeof document==='undefined'||!plan.reference||plan.mode==='defer')return url;
  const result=await assessImage(url,plan);
  if(result.status==='corrected'||result.status==='review'){
    try{
      const {notifyPortrait}=await import('../components/PortraitNotice');
      notifyPortrait(url,result.status);
    }catch{ /* A notification must not interrupt delivery. */ }
  }
  return result.url;
}

export function personaPlan(params:{persona:{referenceImage?:string;avatar?:string;alternateReferenceImage?:string};referenceImage?:string;prompt:string},result:{participants?:string[];quality?:{expectedParticipantCount:number}|null}):CheckPlan{
  if((result.participants?.length||0)>1 || (result.quality?.expectedParticipantCount??1)!==1)return {};
  const p=params.persona;
  return {reference:params.referenceImage||p.referenceImage||p.avatar||p.alternateReferenceImage,prompt:params.prompt};
}
