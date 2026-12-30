import { VOICE_CLONING_MODELS, type VoiceCloningModel } from './voiceCloningModels';

// Provider catalog/documentation snapshot, checked 2026-09-17. Catalog presence
// is not account entitlement and must never make an unimplemented adapter runnable.
export type VoiceCatalogEntry = VoiceCloningModel & { documentation?: string; availability?: string };
const pending = (provider: string, model: string, name: string, description: string, documentation: string, availability = 'Not connected in this app'): VoiceCatalogEntry => ({
  id: `catalog:${provider}:${model}`, provider, model, name, description, documentation, availability, kind: 'unavailable',
});
const fal = (model: string, name: string, description = 'Cloning from a reference recording.') => pending('Fal', model, name, description, `https://fal.ai/models/${model}`);
const wiro = (model: string, name: string, description: string) => pending('Wiro', model, name, description, `https://wiro.ai/models/${model}`);

export const VOICE_CLONING_CATALOG: VoiceCatalogEntry[] = [
  ...VOICE_CLONING_MODELS,
  pending('ElevenLabs', 'professional', 'ElevenLabs Professional Voice Clone', 'A trained clone with speaker verification and plan requirements. Existing completed account voices can be selected in My ElevenLabs Voices.', 'https://elevenlabs.io/docs/overview/capabilities/voices', 'Train in Sound apps → Clone a Voice → Professional Voice Clone'),
  fal('fal-ai/zonos', 'Zonos'),
  fal('fal-ai/dia-tts/voice-clone', 'Dia TTS Voice Clone', 'Reference-based dialogue voice cloning.'),
  fal('fal-ai/kling-video/create-voice', 'Kling Create Voice', 'Creates voices for Kling video voice control, not standalone persona calls.'),
  wiro('wiro/rvc-voice-clone-youtube', 'RVC Voice Clone / Song Cover', 'Voice conversion for song covers using a trained RVC voice model. Not a spoken-call voice.'),
  pending('Cartesia', 'instant', 'Cartesia Instant Voice Clone', 'Creates a reusable Cartesia voice from a short recording. Account access and supported synthesis engine must be checked.', 'https://docs.cartesia.ai/build-with-cartesia/capability-guides/clone-voices'),
  pending('Cartesia', 'professional', 'Cartesia Professional Voice Clone', 'Professional voice training with provider plan and enrollment requirements.', 'https://www.cartesia.ai/pricing', 'Provider enrollment required'),
  pending('OpenAI', 'custom-voices', 'OpenAI Custom Voices', 'Requires custom-voice account access, a consent recording and a voice sample. Stock Nova/Onyx voices are not clones.', 'https://developers.openai.com/api/docs/guides/text-to-speech', 'Restricted access · not connected'),
  pending('HeyGen', 'instant', 'HeyGen Instant Voice Clone (Starfish)', 'Clones a single recording for Starfish speech and HeyGen videos; requires a completed clone before use.', 'https://developers.heygen.com/docs/voices/instant-voice-clone'),
  pending('HeyGen', 'professional', 'HeyGen Professional Voice Clone', 'Requires provider enablement, a purchased voice slot and at least 20 minutes of recordings.', 'https://developers.heygen.com/docs/voices/professional-voice-clone', 'Provider enrollment required'),
  pending('Venice', 'tts-chatterbox-hd', 'Chatterbox HD Voice Clone', 'Reference-based voice handles expire after seven days; the recording must be retained for renewal.', 'https://docs.venice.ai/guides/media/voice-cloning'),
  pending('Atlas Cloud', 'bytedance/seed-audio-1.0', 'ByteDance Seed Audio 1.0', 'Speech using up to three audio references, each no longer than 30 seconds.', 'https://www.atlascloud.ai/docs/models/audio'),
  pending('Runware', 'alibaba:qwen@3-tts-1.7b-base', 'Qwen3-TTS 1.7B Base', 'Reference cloning with recording transcript. Arabic is not a listed output language.', 'https://runware.ai/docs/models/alibaba-qwen3-tts-1-7b-base/examples'),
  pending('Runware', 'fishaudio:s2.1@pro', 'Fish Audio S2.1 Pro', 'Single-speaker reference cloning; requires the reference audio transcript.', 'https://runware.ai/docs/models/fish-audio-s2-1-pro'),
];

export const VOICE_CATALOG_NOTES = [
  'Available models depend on your provider accounts. Arabic and dialect quality still need a listening test.',
  'MiniMax speech engines reuse the same clone: WaveSpeed lists 02 HD/Turbo, 2.5 preview HD/Turbo, 2.6 HD/Turbo and 2.8 HD/Turbo. The app currently plays its MiniMax clone through 2.6 HD.',
  'Gemini offers preset speech and live conversation voices; no recording-based cloning endpoint was verified for the configured Gemini API.',
  'Speech-to-speech conversion, preset voices and voice design are not additional cloning models. Singing and video-only entries are identified in their descriptions.',
];
