import {voiceCloningModel} from '../shared/voiceCloningModels';
import {createGenerationQuote} from './creditPricing';
import {SelectedSpeechError} from './selectedSpeech';

// Quote the same model and text as the job. Reference files, URLs and credentials
// must never enter the quote payload or the payment ledger.
export async function waveVoiceQuote(kind:'preview'|'clone'|'speech',engine:string,text:string,key:string,send=fetch){
  const model=voiceCloningModel(engine);
  const unavailable=()=>new SelectedSpeechError('Voice pricing unavailable. No job submitted.',503);
  if(!key||!model?.model||model.provider!=='WaveSpeed')throw unavailable();
  const model_id=model.model;
  const input=engine==='mureka-vocal'?{}:{text};
  try{
    const response=await send('https://api.wavespeed.ai/api/v3/model/price',{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model_id,input}),signal:AbortSignal.timeout(6500),redirect:'error'
    });
    if(!response.ok)throw unavailable();
    const {data}=await response.json();
    const usd=data?.discounted_price;
    if(data?.model_id!==model_id||data.currency!=='USD'||!Number.isFinite(usd)||usd<=0)throw unavailable();
    return createGenerationQuote({kind:'speech',category:kind==='clone'?'clone':'speech',provider:'WaveSpeed',
      modelId:engine,providerCostUsd:usd,quoteSource:kind==='speech'?'provider-speech-quote':'queued-'+kind});
  }catch{throw unavailable();}
}
