import { voiceCloningModel } from '../../shared/voiceCloningModels';

export function savedCloneLabel(engine?:string, id?:string) {
  const model=voiceCloningModel(engine);
  if(model?.kind==='preset')return null;
  if(id && (!engine || model?.id==='elevenlabs' || /^eleven_/.test(engine)) && /^[a-zA-Z0-9]{18,24}$/.test(id))return 'ElevenLabs';
  return model ? model.provider+' · '+model.name : engine || 'Saved recording';
}
