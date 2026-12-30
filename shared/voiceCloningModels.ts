export type VoiceCloningModel = { id: string; name: string; provider: string; kind: 'reference' | 'enrollment' | 'preset' | 'singing' | 'unavailable'; description: string; model?: string; aliases?: string[]; transcriptRequired?: boolean; voices?: string[] };
export const VOICE_CLONING_MODELS: VoiceCloningModel[] = [
 {id:'elevenlabs',name:'ElevenLabs Instant Voice Clone',provider:'ElevenLabs',kind:'enrollment',description:'Create a reusable ElevenLabs voice for speech and live calls. Compatible with ElevenLabs v2 and v3 speech models.',aliases:['elevenlabs-v3','elevenlabs-v2']},
 {id:'grok-tts',name:'Grok Custom Voice',provider:'xAI',kind:'enrollment',description:'Clone one recording with Grok Enterprise API access, or select a voice from your connected Grok team.'},
 {id:'wavespeed:zonos2',name:'Zyphra Zonos2',provider:'WaveSpeed',kind:'reference',model:'wavespeed-ai/zonos2',description:'Generate speech using the primary reference recording.',aliases:['zonos2']},
 {id:'fal:zonos2',name:'Fal Zonos2',provider:'Fal',kind:'reference',model:'fal-ai/zonos2',description:'Multilingual reference-based speech through Fal. Arabic text is passed through without English normalization.',aliases:['fal-zonos2']},
 {id:'fal:chatterbox-multilingual',name:'Fal Chatterbox Multilingual',provider:'Fal',kind:'reference',model:'fal-ai/chatterbox/text-to-speech/multilingual',description:'Arabic-capable reference speech through Fal with language-aware synthesis.',aliases:['fal-chatterbox-multilingual']},
 {id:'wavespeed:qwen3-clone',name:'Qwen3-TTS Voice Clone',provider:'WaveSpeed',kind:'reference',model:'wavespeed-ai/qwen3-tts/voice-clone',description:'Reference-based speech with an optional recording transcript. Arabic is not a listed output language.',aliases:['qwen3-clone']},
 {id:'wavespeed:seed-speech',name:'ByteDance Seed Speech 2.0',provider:'WaveSpeed',kind:'preset',model:'bytedance/seed-speech-tts-2.0',description:'Preset voices with delivery instructions. This API does not clone uploaded recordings.',aliases:['seed-speech'],voices:['stokie_en','dacey_en','tim_en','kian_en_zh','sophie_en_zh','vivi_mixed_en_zh_ja_es_id']},
 {id:'wavespeed:omnivoice',name:'OmniVoice',provider:'WaveSpeed',kind:'reference',model:'wavespeed-ai/omnivoice/voice-clone',description:'Multilingual speech from a primary voice reference, with optional transcript and speed control.',aliases:['omnivoice']},
 {id:'playht',name:'PlayHT / PlayAI',provider:'PlayHT',kind:'unavailable',description:'The old ElevenLabs label did not connect to PlayHT. A separate PlayHT integration is required.',aliases:['elevenlabs:playht']},
 {id:'fal:f5-tts',name:'F5-TTS',provider:'Fal',kind:'reference',model:'fal-ai/f5-tts',description:'Voice cloning from reference audio through the Fal API. An optional transcript improves matching.',aliases:['elevenlabs:f5-tts','f5-tts']},
 {id:'mureka-vocal',name:'Mureka Vocal Clone',provider:'WaveSpeed',kind:'singing',model:'mureka-ai/vocal-clone',description:'Create a singing voice ID for Mureka music generation. It cannot be used for spoken calls.',aliases:['elevenlabs:mureka-vocal']},
 {id:'wiro-voice:openmoss/moss-tts-v1-5',name:'OpenMOSS MOSS-TTS v1.5',provider:'Wiro',kind:'reference',model:'openmoss/moss-tts-v1-5',description:'Multilingual speech using your reference recording.'},
 {id:'wiro-voice:k2-fsa/omnivoice',name:'OmniVoice',provider:'Wiro',kind:'reference',model:'k2-fsa/omnivoice',description:'Multilingual reference-based speech with transcript and speed controls.'},
 {id:'wiro-voice:resemble-ai/chatterbox-multilingual',name:'Resemble AI Chatterbox Multilingual',provider:'Wiro',kind:'reference',model:'resemble-ai/chatterbox-multilingual',description:'Expressive reference-based speech, including Arabic.'},
 {id:'wiro-voice:openbmb/voxcpm2',name:'OpenBMB VoxCPM2',provider:'Wiro',kind:'reference',model:'openbmb/voxcpm2',description:'Copy the reference speaker’s timbre without a transcript. Use 5–15 seconds of clear speech.'},
 {id:'wiro-voice:fishaudio/s2-pro',name:'Fish Audio S2 Pro',provider:'Wiro',kind:'reference',model:'fishaudio/s2-pro',description:'Reference-based speech with expressive delivery. Requires the recording’s exact transcript.',transcriptRequired:true},
 {id:'openai:tts',name:'OpenAI Nova / Onyx TTS',provider:'OpenAI',kind:'preset',description:'Choose an OpenAI stock voice. This existing TTS integration does not clone recordings.',voices:['nova','onyx','alloy','echo','fable','shimmer']},
 {id:'minimax-clone',name:'MiniMax Voice Clone',provider:'WaveSpeed',kind:'enrollment',model:'minimax/voice-clone',description:'Create a reusable MiniMax voice and validate it with a speech preview.'},
 {id:'chatterbox',name:'Chatterbox TTS',provider:'WaveSpeed',kind:'reference',model:'chatterbox/text-to-speech',description:'Speech from a reference recording with expression control.'},
 {id:'qwen-tts',name:'Qwen3-TTS Preset Voices',provider:'WaveSpeed',kind:'preset',model:'wavespeed-ai/qwen3-tts/text-to-speech',description:'Generate speech with a Qwen preset voice.',voices:['Vivian','Serena','Ryan','Aiden']},
];
export const voiceCloningModel = (id: unknown): VoiceCloningModel | undefined => typeof id === 'string' ? VOICE_CLONING_MODELS.find(model=>model.id===id || model.aliases?.includes(id)) : undefined;

// File counts describe this application's adapters. Sampling caps are app policy,
// except MiniMax's documented 300-second provider maximum.
export function voiceSamplePolicy(model: VoiceCloningModel) {
  if (model.kind === 'preset') return { files: 0, seconds: 0, label: 'No recording needed' };
  if (model.kind === 'unavailable') return { files: 0, seconds: 0, label: 'Unavailable' };
  const guidance: Record<string, [number, string]> = {
    elevenlabs: [120, '1–10 files · ideal 1–2 min total'],
    'grok-tts': [120, '1 recording · ideally 90–120 seconds'],
    'wavespeed:qwen3-clone': [15, '1 file · ideal 3–15 sec'],
    'wavespeed:omnivoice': [30, '1 file · ideal 6–30 sec'],
    'fal:zonos2': [30, '1 file · ideal 6–30 sec'],
    'fal:chatterbox-multilingual': [30, '1 file · ideal 6–30 sec'],
    'wiro-voice:k2-fsa/omnivoice': [30, '1 file · ideal 6–30 sec'],
    'wiro-voice:fishaudio/s2-pro': [30, '1 file · ideal 10–30 sec'],
    'minimax-clone': [300, '1 file · accepted 10 sec–5 min'],
  };
  const [seconds, label] = guidance[model.id] || [15, '1 file · app sample up to 15 sec'];
  return { files: model.id === 'elevenlabs' ? 10 : 1, seconds, label };
}
