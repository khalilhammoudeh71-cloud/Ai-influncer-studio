import {claimPaidJob,type ReserveJob,type FinishJob} from './jobHold';
import {createHash} from 'node:crypto';
import {isMiniMaxClone,voiceCloningModel} from '../shared/voiceCloningModels';
import {permanentVoiceReference} from '../shared/personaVoiceLibrary';
import {SelectedSpeechError} from './selectedSpeech';
import {validateReferenceAudio,waveReference,waveRequest} from './referenceSpeech';
type Store={get(owner:string,key:string):Promise<any>;claim(owner:string,key:string,value:any):Promise<boolean>;put(owner:string,key:string,value:any):Promise<void>;replace?(owner:string,key:string,previous:any,next:any):Promise<boolean>};
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
const result=(op:any)=>({id:op.id,name:op.name,engine:op.engine,status:op.status,voiceId:op.status==='ready'?op.voiceId:undefined,audioUrl:op.audioUrl,assetKind:op.assetKind,message:op.message});
export class ModelVoiceClones {
 constructor(private store:Store,private env:Record<string,string|undefined>=process.env,private fetcher:typeof fetch=fetch,private finish:FinishJob=async()=>{}){}
 async create(owner:string,input:any,reserve?:ReserveJob){
  if(input.speakerAuthorized!==true)throw new SelectedSpeechError('Confirm you have the speaker’s permission first.',400);
  const model=voiceCloningModel(input.engine);
  if(!model||(!isMiniMaxClone(model.id)&&model.id!=='mureka-vocal'))throw new SelectedSpeechError('Choose a supported hosted clone model.',422);
  const fal=model.provider==='Fal';
  const apiKey=fal?this.env.FAL_KEY||this.env.FAL_API_KEY:this.env.WAVESPEED_API_KEY;
  if(!apiKey)throw new SelectedSpeechError(`Connect your ${model.provider} API key in Settings.`,503);
  if(typeof input.reference!=='string'||!input.reference||input.reference.length>28*1024*1024)throw new SelectedSpeechError('Choose one recording under 20 MB.',400);
  validateReferenceAudio(input.reference);
  const account=hash(apiKey),id=hash(JSON.stringify([owner,model.id,permanentVoiceReference(input.reference)]));
  const key=`model-clone:${id}`;
  const op:any={id,owner,account,engine:model.id,name:String(input.name||'My voice').slice(0,120),status:'submitting',assetKind:model.kind==='singing'?'singing':'speech',authorizedAt:new Date().toISOString(),voiceId:model.id==='minimax-clone'?`studioV${id.slice(0,28)}`:undefined};
  const previous=await this.store.get(owner,key);
  if(previous&&!(input.retryRejected===true&&previous.status==='failed'&&previous.retryable&&this.store.replace))
    return this.status(owner,id);
  const won=await claimPaidJob(op,()=>previous
    ?this.store.replace!(owner,key,previous,op):this.store.claim(owner,key,op),this.finish,reserve);
  if(!won)return this.status(owner,id);
  let submitted=false;
  try{
   const signal=AbortSignal.timeout(45000);
   if(fal){
    submitted=true;
    const response=await this.fetcher(`https://fal.run/${model.model}`,{
     method:'POST',headers:{Authorization:`Key ${apiKey}`,'Content-Type':'application/json'},signal,
     body:JSON.stringify({audio_url:input.reference,text:String(input.text||'Hello. This is my voice preview.').slice(0,1000)}),
    });
    if(!response.ok)throw Object.assign(new SelectedSpeechError(`Fal voice cloning failed (HTTP ${response.status}).`,502),
      {rejected:response.status>=400&&response.status<500&&response.status!==408});
    const data=await response.json();
    if(typeof data.custom_voice_id!=='string'||!data.custom_voice_id.trim())throw new Error('Missing voice ID');
    op.voiceId=data.custom_voice_id;
    op.audioUrl=data.audio?.url;
    op.status='ready';
    op.message='MiniMax voice created through fal.';
    await this.store.put(owner,`model-voice:${op.engine}:${op.voiceId}`,{owner,account,engine:op.engine,voiceId:op.voiceId,status:'ready'});
    await this.store.put(owner,key,op);
    return this.settle(op);
   }
   const audio=await waveReference(input.reference,this.env,this.fetcher,signal);
   const payload=model.id==='minimax-clone'?{audio,custom_voice_id:op.voiceId,model:'speech-2.6-hd',text:String(input.text||'Hello. This is my voice preview.').slice(0,2000)}:{audio};
   submitted=true;const task=await waveRequest(model.model!,payload,this.env,this.fetcher,signal);
   if(!task.id)throw Error('The provider did not return a prediction ID.');
   op.taskId=task.id;op.status='processing';await this.store.put(owner,key,op);
   return result(op);
  }catch(error){op.retryable=!submitted||(error as any)?.rejected===true;op.status=op.retryable||(error as any)?.terminal?'failed':'unknown';op.message=op.status==='failed'?(error as Error).message:'The submission could not be confirmed. Check status or provider history before creating another clone.';await this.store.put(owner,key,op);return this.settle(op);}
 }
 async status(owner:string,id:string){
  const key=`model-clone:${id}`,op=await this.store.get(owner,key);
  if(!op||op.owner!==owner)throw new SelectedSpeechError('This clone is not available in your account.',404);
  const fal=op.engine==='fal:minimax-clone';
  const apiKey=fal?this.env.FAL_KEY||this.env.FAL_API_KEY:this.env.WAVESPEED_API_KEY;
  if(op.account!==hash(apiKey||''))throw new SelectedSpeechError(`Reconnect the ${fal?'Fal':'WaveSpeed'} account used to create this clone.`,409);
  if(!op.taskId||op.status==='ready'||op.status==='failed')return this.settle(op);
  try{
   const task=await waveRequest(`predictions/${encodeURIComponent(op.taskId)}/result`,undefined,this.env,this.fetcher,AbortSignal.timeout(20000));
   if(task.status!=='completed')return result(op);
   const outputs=task.outputs||[];
   if(op.assetKind==='singing'){
    for(const output of outputs){let data=output;
     if(typeof output==='string'){
      try{data=JSON.parse(output);}catch{
       // Some providers return a JSON result file instead of the object itself.
       let url:URL;try{url=new URL(output);}catch{continue;}
       if(url.protocol==='https:'&&(url.hostname==='wavespeed.ai'||url.hostname.endsWith('.wavespeed.ai'))){const response=await this.fetcher(url,{signal:AbortSignal.timeout(10000)});if(response.ok)data=await response.json();}
      }
     }
     if(data&&typeof data==='object'&&data.vocal_id)op.voiceId=String(data.vocal_id);
    }
    if(!op.voiceId)throw new SelectedSpeechError('Mureka completed without a readable vocal ID. Check its provider history.',502);
   }else{
    op.audioUrl=outputs.map((item:any)=>typeof item==='string'?item:item.audio_url||item.url).find((url:any)=>typeof url==='string'&&url.startsWith('https://'));
    if(!op.audioUrl)throw new SelectedSpeechError('MiniMax completed without a speech preview. Check its provider history.',502);
   }
   op.status='ready';op.message=op.assetKind==='singing'?'Singing voice created. Use this vocal ID with Mureka music models.':'MiniMax voice created and preview generated.';
   await this.store.put(owner,`model-voice:${op.engine}:${op.voiceId}`,{owner,account:op.account,engine:op.engine,voiceId:op.voiceId,status:'ready'});
  }catch(error){if((error as any)?.terminal)op.status='failed';op.message=error instanceof Error?error.message:'Clone status check failed. Check again without resubmitting.';}
  await this.store.put(owner,key,op);return this.settle(op);
 }
 private async settle(op:any){
  if(op.hold&&(op.status==='ready'||op.status==='failed'))await this.finish(op.hold,{ok:op.status==='ready'});
  return result(op);
 }
 async authorize(owner:string,voiceId:string,engine='minimax-clone'){
  const key=engine==='fal:minimax-clone'?this.env.FAL_KEY||this.env.FAL_API_KEY:this.env.WAVESPEED_API_KEY;
  const voice=await this.store.get(owner,`model-voice:${engine}:${voiceId}`);
  if(!isMiniMaxClone(engine)||!key||!voice||voice.owner!==owner||voice.status!=='ready'||voice.account!==hash(key))throw new SelectedSpeechError('This MiniMax voice is not available in your account. Select a ready clone from this account.',403);
 }
}
