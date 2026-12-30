import {pilotCosts,pausedTools,text3dCosts} from './launchPricing';
import type {Category} from '../shared/studioPlans';
import {createGenerationQuote,speechQuote} from './creditPricing';

export function unitQuote(unit:string,category:Category){
  let cost:unknown;
  try {
    const overrides=JSON.parse(process.env.STUDIO_UNIT_COSTS_USD||'{}');
    cost=Object.prototype.hasOwnProperty.call(overrides,unit)?overrides[unit]:
      process.env.STUDIO_PRICE_PROFILE==='pilot-v1'?pilotCosts[unit]:undefined;
  }
  catch { return; }
  if(typeof cost!=='number'||!Number.isFinite(cost)||cost<=0)return;
  const kind=category==='clone'||category==='speech'?'speech':category==='edit'?'image':
    category==='avatar'||category==='video'||category==='image'?category:'analysis';
  return createGenerationQuote({kind,category,provider:'Studio',modelId:unit,
    providerCostUsd:cost,quoteSource:'configured-unit-estimate'});
}

export function requiresUsageTracking(path:string){
  return /^\/(?:native-voice\/(?:agent|[^/]+\/session)|agent\/(?:voice-chat|maya-speech-stream|realtime-transcription-token)|elevenlabs-clone-voice|elevenlabs-tools|dubbing|voice-remixes(?:\/[^/]+\/save)?)\/?$/i.test(path);
}

export function requestQuote(unit:string,category:Category,body:any){
  if(process.env.STUDIO_PRICE_PROFILE==='pilot-v1'){
    if(pausedTools.includes(unit))return;
    if(unit==='generate-3d'){
      const id=body?.modelId;
      if(body?.sourceImage||typeof id!=='string'||!Object.prototype.hasOwnProperty.call(text3dCosts,id))return;
      return createGenerationQuote({kind:'image',provider:'WaveSpeed',modelId:id,
        providerCostUsd:text3dCosts[id],quoteSource:'provider-model-catalog'});
    }
    if(unit==='generate-voice-note'){
      if(typeof body?.text!=='string'||!body.text.trim())return;
      return speechQuote(unit,body.text);
    }
    if(unit==='transcribe'){
      // Bound the one-minute Whisper unit to uncompressed mono PCM.
      const audio=body?.audio;
      if(typeof audio!=='string'||audio.length>2560100||!/^data:audio\/wav;base64,[A-Za-z0-9+/]+=*$/.test(audio))return;
      const data=Buffer.from(audio.slice(audio.indexOf(',')+1),'base64');
      if(data.length<=44||data.length>1920044||data.toString('ascii',0,4)!=='RIFF'||
        data.toString('ascii',8,16)!=='WAVEfmt '||data.readUInt32LE(16)!==16||
        data.readUInt16LE(20)!==1||data.readUInt16LE(22)!==1||data.readUInt32LE(24)!==16000||
        data.readUInt16LE(34)!==16||data.toString('ascii',36,40)!=='data'||data.readUInt32LE(40)!==data.length-44)return;
    }
  }
  return unitQuote(unit,category);
}
