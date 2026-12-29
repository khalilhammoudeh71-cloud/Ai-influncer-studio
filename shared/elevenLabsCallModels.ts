export const ELEVENLABS_CALL_MODELS = [
  {id:'eleven_v3_conversational',name:'ElevenLabs v3 Conversational'},
  {id:'eleven_flash_v2_5',name:'ElevenLabs Flash 2.5'},
  {id:'eleven_turbo_v2_5',name:'ElevenLabs Turbo 2.5'},
] as const;
export type ElevenLabsCallModel = typeof ELEVENLABS_CALL_MODELS[number]['id'];
export function elevenLabsCallModel(value:unknown):ElevenLabsCallModel {
  if(value===undefined||value===null||value==='')return 'eleven_flash_v2_5';
  if(ELEVENLABS_CALL_MODELS.some(m=>m.id===value))return value as ElevenLabsCallModel;
  throw new Error('Choose an available ElevenLabs call model.');
}

// Keep the saved model family across language switches. English hosted agents
// require v2 for Flash and Turbo. Standalone Studio synthesis supports v2.5.
export function hostedElevenLabsModel(value: unknown, language: string) {
  const id = elevenLabsCallModel(value);
  const choice = ELEVENLABS_CALL_MODELS.find(m => m.id === id)!;
  if (language !== 'en' || id === 'eleven_v3_conversational') return choice;
  return id === 'eleven_flash_v2_5'
    ? {id:'eleven_flash_v2',name:'ElevenLabs Flash 2'} as const
    : {id:'eleven_turbo_v2',name:'ElevenLabs Turbo 2'} as const;
}
