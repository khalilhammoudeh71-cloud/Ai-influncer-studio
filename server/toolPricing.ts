import type {Category} from '../shared/studioPlans';
import {createGenerationQuote} from './creditPricing';

export function unitQuote(unit:string,category:Category){
  let cost:unknown;
  try { cost=JSON.parse(process.env.STUDIO_UNIT_COSTS_USD||'{}')?.[unit]; }
  catch { return; }
  if(typeof cost!=='number'||!Number.isFinite(cost)||cost<=0)return;
  const kind=category==='clone'||category==='speech'?'speech':category==='edit'?'image':
    category==='avatar'||category==='video'||category==='image'?category:'analysis';
  return createGenerationQuote({kind,category,provider:'Studio',modelId:unit,
    providerCostUsd:cost,quoteSource:'configured-unit-estimate'});
}

export function requiresUsageTracking(path:string){
  return /^\/(?:native-voice\/(?:agent|[^/]+\/session)|agent\/(?:voice-chat(?:-stream)?|maya-speech-stream|realtime-transcription-token)|elevenlabs-clone-voice|elevenlabs-tools|voice-remixes(?:\/[^/]+\/save)?)\/?$/i.test(path);
}
