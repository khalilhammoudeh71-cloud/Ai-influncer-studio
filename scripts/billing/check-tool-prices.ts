import {readFileSync} from 'node:fs';
import {VOICE_CLONING_MODELS} from '../../shared/voiceCloningModels';
import {pausedTools,text3dCosts} from '../../server/launchPricing';
import {unitQuote} from '../../server/toolPricing';
import type {Category} from '../../shared/studioPlans';

// Read only. Never dump environment contents or try provider calls.
const tools=new Map<string,Category>();
for(const file of ['index','routes','nativeVoice','voiceRecognition','dialectTeaching']){
  const source=readFileSync(new URL('../../server/'+file+'.ts',import.meta.url),'utf8');
  for(const match of source.matchAll(/meteredJson\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/g)){
    tools.set(match[1],match[2] as Category);
  }
}
for(const model of VOICE_CLONING_MODELS){
  if(model.provider==='WaveSpeed'&&['preset','reference'].includes(model.kind))tools.set('preview-'+model.id,'speech');
  if(['minimax-clone','mureka-vocal'].includes(model.id))tools.set('clone-'+model.id,'clone');
}
tools.set('studio-reply','call');
const pilot=process.env.STUDIO_PRICE_PROFILE==='pilot-v1';
const missing:string[]=[],dynamic:string[]=[],paused:string[]=[];
for(const [id,category] of tools){
  if(pilot&&pausedTools.includes(id))paused.push(id);
  else if(pilot&&(id.startsWith('preview-')||id.startsWith('clone-')||id==='voice-clone'||id==='generate-voice-note'||id==='generate-3d'))dynamic.push(id);
  else if(!unitQuote(id,category))missing.push(id);
}
console.log('Total',tools.size,'fixed',tools.size-missing.length-paused.length-dynamic.length,'request-priced',dynamic.length,'paused',paused.length);
if(pilot){
  console.log('Priced 3D models',Object.keys(text3dCosts).length);
  console.log('Requires a WaveSpeed quote at submission. No provider requests made.');
  console.log('Unavailable to customers',paused.join(', '));
}
if(missing.length){
  console.log('Missing or invalid unit keys',missing.sort().join(', '));
  process.exitCode=1;
}
