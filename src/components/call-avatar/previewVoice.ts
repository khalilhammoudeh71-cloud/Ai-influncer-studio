import type { Persona } from '../../types';
import { AUTO_PERSONA_VOICE_ENGINE, getSavedPersonaVoice, resolvePersonaVoiceEngine } from '../../utils/personaVoiceEngine';
import { studioSpeechRequest } from '../../utils/studioCallSpeech';

export type PreviewVoice = {
  label: string;
  voiceId: string;
  model: string;
  language: 'ar' | 'en';
  settings?: Partial<Persona>;
};

export const sampleVoice: PreviewVoice = {
  label: 'Sample voice',
  voiceId: 'EXAVITQu4vr4xnSDxMaL',
  model: 'eleven_flash_v2_5',
  language: 'en',
};

export function savedPreviewVoice(persona?: Persona): PreviewVoice | undefined {
  if (!persona || persona.id === 'empty') return;
  const voiceId = getSavedPersonaVoice(persona).voiceId?.trim();
  if (!voiceId) return;
  const model = resolvePersonaVoiceEngine(persona, AUTO_PERSONA_VOICE_ENGINE);
  if (model !== 'grok-tts' && !model.startsWith('eleven_')) return;
  // Only include the same delivery preferences used for a call. No audio samples or reference photos.
  const { activePersona } = studioSpeechRequest({ persona, voiceId, voiceModel: model }, '');
  return {
    label: persona.name + ' · Saved voice',
    voiceId,
    model,
    language: persona.elevenLabsLanguageOverride || 'en',
    settings: activePersona,
  };
}

export class PreviewVoiceError extends Error {}

export function checkedPreviewAudio(voice: PreviewVoice, result: {audioUrl: string; voiceId?: string}) {
  if (result.voiceId !== voice.voiceId || !result.audioUrl) throw new PreviewVoiceError();
  return result.audioUrl;
}
