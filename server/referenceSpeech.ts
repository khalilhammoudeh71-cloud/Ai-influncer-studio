import { createHmac } from 'node:crypto';
import { voiceCloningModel } from '../shared/voiceCloningModels';
import { SelectedSpeechError } from './selectedSpeech';

export type ReferenceSpeechOptions = {reference?:string;referenceText?:string;voiceId?:string;speed?:number;exaggeration?:number;voicePrompt?:string;language?:string;signal?:AbortSignal};
type Dependencies = {env?:Record<string,string|undefined>;fetchImpl?:typeof fetch;pollMs?:number;timeoutMs?:number};
export function buildReferenceSpeechInput(engine:string,text:string,options:ReferenceSpeechOptions) {
 const selected=voiceCloningModel(engine);
 if(!selected || selected.kind==='unavailable')throw new SelectedSpeechError(`${selected?.name || engine} has no configured speech integration.`,422);
 const {reference,referenceText='',voiceId,speed=1,exaggeration=.3,voicePrompt=''}=options;
 if(selected.kind==='reference'&&!reference)throw new SelectedSpeechError('Choose a primary voice recording first.',422);
 if(selected.transcriptRequired&&!referenceText.trim())throw new SelectedSpeechError(`${selected.name} needs the exact transcript of the reference recording.`,422);
 const arabic=/[\u0600-\u06ff]/.test(text);
 const input:Record<string,unknown>={};
 if(selected.provider==='Wiro') {
  Object.assign(input,{prompt:text,inputAudio:reference});
  if(selected.model==='humeai/tada-3b-ml'){
   if(arabic && !referenceText.trim())throw new SelectedSpeechError('Include the recording transcript for Arabic TADA speech.',422);
   Object.assign(input,{language:arabic?'ar':'en',...(referenceText?{referenceText}:{})});
  }
  if(selected.model==='nineninesix/kani-tts-2-en')input.languageTag='en_us';
  if(selected.model==='resemble-ai/chatterbox-turbo')Object.assign(input,{exaggeration,cfg_weight:.5,temperature:.8});
  if(selected.model==='openmoss/moss-ttsd') {
   delete input.prompt;
   delete input.inputAudio;
   Object.assign(input,{dialogue:'[S1] '+text,inputAudio1:reference,inputText1:referenceText});
  }
  if(selected.model==='openmoss/moss-tts-realtime') { delete input.prompt; input.text=text; }
  if(selected.model==='openbmb/voxcpm')Object.assign(input,{cfgValue:2,referencePrompt:referenceText});
  if(selected.model==='wiro/voice-clone')Object.assign(input,{language:arabic?'ar':'en',temp:.75});
  if(selected.model==='fishaudio/s2-pro')Object.assign(input,{prompt:`<|speaker:0|>${text}`,referenceText});
  if(selected.model==='k2-fsa/omnivoice')Object.assign(input,{referenceText,speed,language:arabic?'arb':'None'});
  if(selected.model==='openmoss/moss-tts-v1-5')input.language=arabic?'Arabic':'None';
  if(selected.model==='resemble-ai/chatterbox-multilingual')Object.assign(input,{language:arabic?'ar':'en',exaggeration,cfg_weight:.5,temperature:.8,topP:1});
  if(selected.model==='openbmb/voxcpm2')input.cfgValue=2;
 } else if(selected.provider==='Fal') {
  if(selected.id==='fal:zonos2') Object.assign(input,{reference_audio_url:reference,text});
  else if(selected.id==='fal:chatterbox-multilingual') Object.assign(input,{text,audio_url:reference,custom_audio_language:arabic?'arabic':'english',exaggeration,temperature:.8,cfg_scale:.5});
  else if(selected.id==='fal:minimax-clone' && voiceId)
   Object.assign(input,{prompt:text,voice_setting:{voice_id:voiceId,speed},output_format:'url'});
  else if(selected.id==='fal:qwen-1.7b'||selected.id==='fal:qwen-0.6b')
   Object.assign(input,{audio_url:reference,...(referenceText.trim()?{reference_text:referenceText}:{})});
  else if(['fal:chatterbox','fal:chatterbox-turbo','fal:chatterbox-hd'].includes(selected.id))
   Object.assign(input,{text,audio_url:reference});
  else if(selected.id==='fal:index-tts-2') Object.assign(input,{prompt:text,audio_url:reference});
  else if(selected.id==='fal:tada-3b'||selected.id==='fal:tada-1b')
   Object.assign(input,{prompt:text,audio_url:reference,...(referenceText.trim()?{transcript:referenceText}:{})});
  else if(selected.id==='fal:vibevoice'||selected.id==='fal:vibevoice-7b')
   Object.assign(input,{script:`Speaker 0: ${text}`,speakers:[{audio_url:reference}]});
  else if(selected.id==='fal:f5-tts'||selected.id==='fal:e2-tts')
   Object.assign(input,{gen_text:text,ref_audio_url:reference,ref_text:referenceText,model_type:selected.id==='fal:e2-tts'?'E2-TTS':'F5-TTS',remove_silence:false});
  else throw new SelectedSpeechError('This Fal voice has no configured speech integration.',422);
 }
 else if(selected.id==='wavespeed:seed-audio')Object.assign(input,{prompt:text,audios:[reference],duration:Math.max(10,Math.min(120,Math.ceil(text.length/10))),speed,output_format:'mp3'});
 else if(selected.id==='wavespeed:zonos2')Object.assign(input,{audio:reference,text,clean_speaker_background:false});
 else if(selected.id==='wavespeed:qwen3-clone')Object.assign(input,{audio:reference,text,reference_text:referenceText,language:'auto'});
 else if(selected.id==='wavespeed:omnivoice')Object.assign(input,{audio:reference,text,reference_text:referenceText,speed});
 else if(selected.id==='chatterbox')Object.assign(input,{reference_audio:reference,text,exaggeration});
 else if(selected.id==='wavespeed:seed-speech')Object.assign(input,{text,voice:voiceId||'stokie_en',voice_instruction:voicePrompt,speed,output_format:'mp3'});
 else if(selected.id==='qwen-tts')Object.assign(input,{text,voice:voiceId||'Vivian',language:'auto'});
 else if(selected.id==='minimax-clone'&&voiceId)Object.assign(input,{text,voice_id:voiceId,speed});
 else throw new SelectedSpeechError(`${selected.name} requires its voice creation flow before speech.`,422);
 return {provider:selected.provider,model:selected.id==='fal:minimax-clone'?'fal-ai/minimax/speech-2.6-hd':selected.id==='minimax-clone'?'minimax/speech-2.6-hd':selected.model!,input};
}
function audioUrl(value:any):string|undefined {
 if(typeof value==='string'&&/^https:\/\//.test(value))return value;
 if(Array.isArray(value))return value.map(audioUrl).find(Boolean);
 if(value&&typeof value==='object')return audioUrl(value.url)||audioUrl(value.audio_url)||audioUrl(value.audio)||audioUrl(value.outputs);
}
export function waveTaskData(value:any) {return value?.data || value;}
export function assertWaveTask(task:any) {
 if(['failed','cancelled','timeout','deleted'].includes(task?.status))throw Object.assign(new SelectedSpeechError(`WaveSpeed: ${String(task.error || task.status).slice(0,400)}`,502),{terminal:true});
}
export async function waveRequest(path:string,body:unknown|undefined,env:Record<string,string|undefined>,fetcher:typeof fetch=fetch,signal?:AbortSignal) {
 if(!env.WAVESPEED_API_KEY)throw new SelectedSpeechError('Connect your WaveSpeed API key in Settings.',503);
 const response=await fetcher(`https://api.wavespeed.ai/api/v3/${path}`,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${env.WAVESPEED_API_KEY}`,...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal});
 const data=await response.json();
 if(!response.ok || (data.code&&data.code!==200)){
  const status=Number(data.code)||response.status;
  throw Object.assign(new SelectedSpeechError(`WaveSpeed returned HTTP ${status}: ${String(data.message || 'Request failed').slice(0,300)}`,status===429?429:502),{rejected:status>=400&&status<500&&status!==408});
 }
 const task=waveTaskData(data);assertWaveTask(task);return task;
}
export async function waveReference(reference:string,env:Record<string,string|undefined>,fetcher:typeof fetch=fetch,signal?:AbortSignal) {
 validateReferenceAudio(reference);
 if(/^https:\/\//.test(reference))return reference;
 const match=reference.match(/^data:(audio\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/);
 if(!match)throw new SelectedSpeechError('Upload an audio file or use a current HTTPS recording URL.',422);
 const bytes=Buffer.from(match[2],'base64');if(!bytes.length||bytes.length>20*1024*1024)throw new SelectedSpeechError('Audio must be under 20 MB.',422);
 const form=new FormData();form.append('file',new Blob([bytes],{type:match[1]}),'reference.'+(match[1].includes('wav')?'wav':'mp3'));
 const response=await fetcher('https://api.wavespeed.ai/api/v3/media/upload/binary',{method:'POST',headers:{Authorization:`Bearer ${env.WAVESPEED_API_KEY}`},body:form,signal});
 const data=await response.json();const url=data.data?.download_url||data.data?.url||data.download_url||data.url||data.data?.fileUrl;
 if(!response.ok||typeof url!=='string'||!url.startsWith('https://'))throw new SelectedSpeechError('WaveSpeed could not upload the reference recording.',502);
 return url;
}
export function validateReferenceAudio(reference:unknown) {
 if(typeof reference!=='string')throw new SelectedSpeechError('Choose an audio recording.',422);
 if(reference.startsWith('https://')){try{new URL(reference);return;}catch{throw new SelectedSpeechError('Choose a valid recording URL.',422);}}
 const match=reference.match(/^data:(audio\/[\w.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/);
 const size=match?Buffer.from(match[2],'base64').length:0;
 if(!match||size<100||size>20*1024*1024)throw new SelectedSpeechError('Use a valid audio recording under 20 MB.',422);
}
export async function prepareWaveSpeech(input: Record<string,unknown>,env: Record<string,string|undefined>,fetcher: typeof fetch,signal: AbortSignal) {
 const field='reference_audio' in input?'reference_audio':'audio';
 if(input[field])input[field]=await waveReference(String(input[field]),env,fetcher,signal);
 if(Array.isArray(input.audios))input.audios=await Promise.all(input.audios.map(audio=>waveReference(audio,env,fetcher,signal)));
}

export async function renderReferenceSpeech(engine:string,text:string,options:ReferenceSpeechOptions,dependencies:Dependencies={}) {
 const request=buildReferenceSpeechInput(engine,text,options);
 if(options.reference)validateReferenceAudio(options.reference);
 const env=dependencies.env||process.env,fetcher=dependencies.fetchImpl||fetch;
 const signal=AbortSignal.any([AbortSignal.timeout(dependencies.timeoutMs??180000),...(options.signal?[options.signal]:[])]);
 const pause=async()=>{signal.throwIfAborted();await new Promise(resolve=>setTimeout(resolve,dependencies.pollMs??1200));signal.throwIfAborted();};
 if(request.provider==='WaveSpeed') {
  if(!env.WAVESPEED_API_KEY)throw new SelectedSpeechError('Connect your WaveSpeed API key in Settings.',503);
  await prepareWaveSpeech(request.input,env,fetcher,signal);
  let task=await waveRequest(request.model,request.input,env,fetcher,signal);
  while(task.status!=='completed'){
   if(!task.id)throw new SelectedSpeechError('WaveSpeed returned no prediction ID.',502);
   await pause();task=await waveRequest(`predictions/${encodeURIComponent(task.id)}/result`,undefined,env,fetcher,signal);
  }
  const output=audioUrl(task.outputs);if(!output)throw new SelectedSpeechError('WaveSpeed completed without audio.',502);return output;
 }
 if(request.provider==='Fal'){
  const key=env.FAL_KEY||env.FAL_API_KEY;if(!key)throw new SelectedSpeechError('Connect your Fal API key in Settings.',503);
  const post=(model:string,input:Record<string,unknown>)=>fetcher(`https://fal.run/${model}`,{method:'POST',headers:{Authorization:`Key ${key}`,'Content-Type':'application/json'},body:JSON.stringify(input),signal});
  if(request.model.startsWith('fal-ai/qwen-3-tts/clone-voice/')){
   const cloned=await post(request.model,request.input);
   const embedding=audioUrl((await cloned.json()).speaker_embedding);
   if(!cloned.ok||!embedding)throw new SelectedSpeechError('Fal did not return a Qwen speaker embedding.',502);
   request.model=request.model.replace('/clone-voice/','/text-to-speech/');
   request.input={text,speaker_voice_embedding_file_url:embedding,reference_text:request.input.reference_text};
  }
  const response=await post(request.model,request.input);
  const data=await response.json();const output=audioUrl(data.audio_url)||audioUrl(data.audio)||audioUrl(data.output);
  if(!response.ok||!output)throw new SelectedSpeechError(`Fal speech synthesis failed (HTTP ${response.status}).`,502);return output;
 }
 if(!env.WIRO_API_KEY)throw new SelectedSpeechError('Connect your Wiro API key in Settings.',503);
 const headers=()=>{const nonce=Date.now().toString();return {'x-api-key':env.WIRO_API_KEY!,'x-nonce':nonce,...(env.WIRO_API_SECRET?{'x-signature':createHmac('sha256',env.WIRO_API_KEY!).update(env.WIRO_API_SECRET+nonce).digest('hex')}:{})};};
 const form=new FormData();
 for(const [key,value] of Object.entries(request.input)){
  if((key==='inputAudio'||key==='inputAudio1')&&typeof value==='string'&&value.startsWith('data:')){
   const match=value.match(/^data:(audio\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/);if(!match)throw new SelectedSpeechError('Choose a supported audio recording.',422);
   const bytes=Buffer.from(match[2],'base64');if(bytes.length>20*1024*1024)throw new SelectedSpeechError('Audio must be under 20 MB.',422);
   form.append(key,new Blob([bytes],{type:match[1]}),'reference.'+(match[1].includes('wav')?'wav':'mp3'));
  }else if(value!==undefined)form.append(key,String(value));
 }
 const response=await fetcher(`https://api.wiro.ai/v1/Run/${request.model}`,{method:'POST',headers:headers(),body:form,signal});
 const run=await response.json();
 if(!response.ok||run.result===false||!run.taskid)throw new SelectedSpeechError(`Wiro: ${String(run.errors?.[0]?.message||'Could not start speech generation.').slice(0,400)}`,502);
 while(true){
  await pause();
  const result=await fetcher('https://api.wiro.ai/v1/Task/Detail',{method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify({taskid:run.taskid}),signal});
  const data=await result.json();if(!result.ok||data.result===false)throw new SelectedSpeechError('Wiro could not check the speech task.',502);
  const task=data.tasklist?.[0];
  if(['task_error','task_cancel'].includes(task?.status))throw new SelectedSpeechError('Wiro speech generation failed.',502);
  if(task?.status==='task_postprocess_end'){
   if(String(task.pexit)!=='0')throw new SelectedSpeechError('Wiro speech generation failed.',502);
   const output=audioUrl(task.outputs);if(!output)throw new SelectedSpeechError('Wiro completed without audio.',502);return output;
  }
 }
}
