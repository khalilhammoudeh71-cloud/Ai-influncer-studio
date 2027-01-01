import { voiceCloningModel } from '../../shared/voiceCloningModels';

export function savedCloneLabel(engine?:string, id?:string) {
  const model=voiceCloningModel(engine);
  if(model?.kind==='preset')return null;
  if(id && (!engine || model?.id==='elevenlabs' || /^eleven_/.test(engine)) && /^[a-zA-Z0-9]{18,24}$/.test(id))return 'ElevenLabs';
  return model ? model.provider+' · '+model.name : engine || 'Saved recording';
}

// A matching name is only a suggestion. Selecting it goes through the
// usual on-device choice and server authorization for the new ID.
export function replacementClone(error: string, current: string | undefined, name: string,
  listed: readonly {voice_id: string; name: string}[]) {
  if (!current || !error.startsWith('ElevenLabs could not find the selected voice (…'+current.slice(-4)+').') ||
      listed.some(voice=>voice.voice_id===current)) return;
  const normalize=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
  const target=normalize(name);
  if(!target) return;
  const matches=listed.filter(v=>normalize(v.name)===target && savedCloneLabel('elevenlabs',v.voice_id)==='ElevenLabs');
  if(matches.length===1) return matches[0];
}
