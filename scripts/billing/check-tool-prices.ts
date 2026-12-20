import {readFileSync} from 'node:fs';
import {VOICE_CLONING_MODELS} from '../../shared/voiceCloningModels';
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
const missing=[...tools].filter(([id,category])=>!unitQuote(id,category)).map(([id])=>id);
console.log('Configured unit prices',tools.size-missing.length,'of',tools.size);
if(missing.length){
  console.log('Missing or invalid unit keys',missing.sort().join(', '));
  process.exitCode=1;
}
