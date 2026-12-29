import { buildVoiceDelivery, DEFAULT_SPEECH_MODEL } from '../shared/voiceDelivery';
import { mergeVoiceDraft } from '../shared/personaVoiceLifecycle';
import { VoiceLifecycleError } from './personaVoiceLifecycle';

export async function prepareVoiceSave(saved: Record<string, any>, draft: Record<string, any>, verify: (voice: Record<string, any>) => Promise<void>) {
  const merged = mergeVoiceDraft(saved, draft);
  const changed = JSON.stringify(merged) !== JSON.stringify(mergeVoiceDraft(saved, {}));
  if (changed && saved.voiceRevision && draft.voiceRevision !== saved.voiceRevision) throw new VoiceLifecycleError('The persona changed since you opened it. Reload before replacing its voice.');
  const replaced = (merged.voiceId || '') !== (saved.voiceId || '') || (merged.voiceEngine || '') !== (saved.voiceEngine || '');
  if (replaced && merged.voiceId) await verify(merged);
  return merged;
}

export function voiceSaveCheck(voice: Record<string, any>) {
  const model = ['eleven_flash_v2_5', 'eleven_turbo_v2_5', 'eleven_multilingual_v2', 'eleven_v3']
    .includes(voice.elevenLabsSpeechModel) ? voice.elevenLabsSpeechModel : DEFAULT_SPEECH_MODEL;
  const language = ['en', 'ar'].includes(voice.elevenLabsLanguageOverride) ? voice.elevenLabsLanguageOverride : undefined;
  const text = language === 'ar' ? 'مرحباً، هذه تجربة قصيرة لصوتي.' : 'Hello. This is a short check of my voice.';
  const delivery = buildVoiceDelivery('elevenlabs', model, text, {
    voiceStability: 75, voiceLikeness: 85, voiceStyleExaggeration: 20, ...voice,
  }, undefined, 'neutral');
  return { model, language, text: delivery.text, settings: delivery.settings };
}
