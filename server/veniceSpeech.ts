import {parseVeniceSelection, type VeniceSpeechModel} from '../shared/veniceSpeech';
import {SelectedSpeechError} from './selectedSpeech';

const base='https://api.venice.ai/api/v1';
function headers(){
  const key=process.env.Veniceai_api_key || process.env.veniceai_api_key || process.env.VENICEAI_API_KEY || process.env.VENICE_API_KEY;
  if(!key) throw new SelectedSpeechError('Venice speech is not configured.',503);
  return {Authorization:'Bearer '+key,'Content-Type':'application/json'};
}

export function speechCatalog(data:unknown): VeniceSpeechModel[] {
  if(!Array.isArray(data)) return [];
  return data.flatMap(({id,type,model_spec:s})=>{
    if(type!=='tts'||!id||s?.offline||!Array.isArray(s?.voices))return [];
    const voices=s.voices.filter((v:unknown)=>typeof v==='string' && v.trim());
    return voices.length?[{id,name:s.name||id,description:s.description||'',voices}]:[];
  });
}

let cached: {expires:number; models:VeniceSpeechModel[]} | undefined;
export async function veniceCatalog(){
  if(cached && cached.expires>Date.now())return cached.models;
  const response=await fetch(base+'/models?type=tts',{headers:headers(),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new SelectedSpeechError('Could not load Venice speech models. Check API access.',503);
  const models=speechCatalog((await response.json()).data);
  if(!models.length) throw new SelectedSpeechError('Venice has no available preset voices.',503);
  cached={models,expires:Date.now()+300000};
  return models;
}

export function speechPair(engine:string,models:VeniceSpeechModel[]){
  const pair=parseVeniceSelection(engine);
  if(!pair || !models.find(m=>m.id===pair.model)?.voices.includes(pair.voice))
    throw new SelectedSpeechError('Choose a currently available Venice model and voice.',422);
  return pair;
}

export function speechAudio(bytes:Buffer) {
  // Some responses label a WAV file as audio/mpeg.
  const wav=bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WAVE';
  const mp3=bytes.toString('ascii',0,3)==='ID3'||(bytes[0]===255 && (bytes[1]&224)===224);
  if(bytes.length<=44||(!wav&&!mp3))throw new SelectedSpeechError('Venice returned no playable speech.',502);
  return 'data:audio/'+(wav?'wav':'mpeg')+';base64,'+bytes.toString('base64');
}

export async function veniceSpeech(pair:{model:string;voice:string},text:string,signal:AbortSignal) {
  const response=await fetch(base+'/audio/speech',{method:'POST',headers:headers(),
    body:JSON.stringify({model:pair.model,voice:pair.voice,input:text}),
    signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])});
  if(!response.ok){
    const status=response.status;
    throw new SelectedSpeechError(status===429?'Venice is busy. Try again shortly.':
      status===402?'Venice speech credits are exhausted.':
      'Venice could not speak this text with the selected voice. Try another preset or model.',status);
  }
  return speechAudio(Buffer.from(await response.arrayBuffer()));
}
