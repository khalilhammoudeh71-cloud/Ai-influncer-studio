import type { VoiceEmotion } from '../../shared/voiceDelivery';
import type { Persona } from '../types';
import { resolvePersonaVoiceEngine } from './personaVoiceEngine';

export type StudioVoice = {
  persona: Persona & {callPreferences?: import('../../shared/voiceCallPreferences').CallPreferences};
  voiceModel: string;
  voiceId?: string;
  voiceReference?: string;
};

export function bindStudioVoice(persona: Persona, engine: string, grokId: string, saved: Pick<StudioVoice,'voiceId'|'voiceReference'>, elevenClone?:string): StudioVoice {
  const voiceModel = resolvePersonaVoiceEngine(persona, engine);
  if (elevenClone && voiceModel.startsWith('eleven')) return {persona:{...persona}, voiceModel, voiceId:elevenClone};
  return { persona: {...persona}, voiceModel, ...(voiceModel === 'grok-tts' ? {voiceId: engine === 'grok-tts' ? grokId : saved.voiceId} : saved) };
}

export function usesWholeReply(model: string) {
  return model.startsWith('eleven') || model === 'grok-tts';
}

export function finalStudioText(metadata: {done?: boolean; text?: string}, partial: string, wholeReply: boolean) {
  if (wholeReply && !metadata.done) throw new Error('The reply stream was interrupted before completion.');
  return metadata.text?.trim() || partial.trim();
}

export function studioSpeechRequest({persona, voiceModel, voiceId, voiceReference}: StudioVoice, text: string, emotion?: VoiceEmotion, video = false) {
  if (voiceModel === 'grok-tts') {
    if (!voiceId) throw new Error('Choose a saved Grok clone first.');
    return {engine: voiceModel, voiceId, text, activePersona: {id: persona.id}};
  }
  if (voiceModel.startsWith('venice:')) return {engine: voiceModel, text};
  if (voiceModel.startsWith('eleven')) {
    // An enrolled clone needs its ID and delivery preferences only, never the raw recording.
    const {id, callPreferences, personalitySettings, personalityTraits, voiceStability, voiceLikeness,
      voiceStyleExaggeration, voiceSpeakingSpeed, elevenLabsSpeakerBoost, elevenLabsLanguageOverride,
      elevenLabsPronunciationDictionaries} = persona;
    return {engine:'elevenlabs', voiceId, text, activePersona:{id, studioConversation:voiceModel==='eleven_v3_conversational', callPreferences, personalitySettings,
      personalityTraits, voiceStability, voiceLikeness, voiceStyleExaggeration, voiceSpeakingSpeed,
      elevenLabsSpeakerBoost, elevenLabsLanguageOverride, elevenLabsPronunciationDictionaries},
      speechModel:voiceModel, stream:!!voiceId, emotion:video && persona.callPreferences?.expression !== 'Calm' ? emotion ?? 'neutral' : 'neutral' as const};
  }
  return {engine:voiceModel, voiceId, voiceReference, text, activePersona:persona, emotion};
}

// Adjust tempo after synthesis so v3 doesn't reinterpret the delivery on every turn.
export function studioTempo(persona:StudioVoice['persona']) {
  const speed=persona.callPreferences?.callSpeed ?? persona.voiceSpeakingSpeed ?? 1;
  return Number.isFinite(speed) ? Math.max(.7,Math.min(1.2,speed)) : 1;
}
export function setStudioTempo(audio:HTMLAudioElement,model:string,speed:number) {
  const rate=model==='eleven_v3_conversational' ? speed : 1;
  audio.preservesPitch=true;
  audio.defaultPlaybackRate=rate;
  audio.playbackRate=rate;
}
