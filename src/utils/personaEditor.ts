import type { Persona } from '../types';
import type { IdentityView } from '../../shared/personaIdentitySet';
import { normalizePersonality, type PersonalitySettings } from '../../shared/personality';
import { voiceCloningModel } from '../../shared/voiceCloningModels';
import type { VoiceSample } from './voiceThumbnail';

function readDraft(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // A partial local write must not prevent the editor from opening.
  }
  return {};
}

export function initialPersonaEditor(persona: Persona | null | undefined, rawDraft: string | null, steps: number) {
  const draft = readDraft(persona ? null : rawDraft);
  const field = (name: keyof Persona, fallback = '') => {
    const value = persona ? persona[name] : draft[name];
    return typeof value === 'string' && value ? value : fallback;
  };
  const traits = persona?.personalityTraits;
  const settings: PersonalitySettings = persona ? normalizePersonality(persona)
    : draft.personalitySettings && typeof draft.personalitySettings === 'object' && !Array.isArray(draft.personalitySettings)
      ? draft.personalitySettings : {voiceEnabled:false};
  const photos = new Set([persona?.referenceImage, persona?.avatar, ...(persona?.additionalReferenceImages ?? [])]
    .filter((url): url is string => typeof url === 'string' && !!url));
  const referenceImages = [...photos];
  const identityDetails: Record<string, {view:IdentityView; approved:boolean}> = Object.fromEntries(
    referenceImages.map((image, index) => {
      const saved = persona?.identityReferences?.find(ref => ref.image === image);
      return [image, {
        view: saved?.view ?? (index === 0 ? 'front' : 'other'),
        approved: saved?.approved ?? (persona?.identityReferences === undefined && index === 0),
      }];
    })
  );
  const generationsVault = (persona?.visualLibrary ?? []).filter(item =>
    item && item.model !== 'Uploaded Reference' && item.prompt !== 'Reference Photo' &&
    !String(item.id).startsWith('ref-photo') && !photos.has(typeof item === 'string' ? item : item.url)
  );
  const audioSampleList: VoiceSample[] = Array.isArray(persona?.audioSamples) && persona.audioSamples.length
    ? persona.audioSamples : persona?.voiceSampleUrl ? [{name:'voice_sample.wav', base64:persona.voiceSampleUrl}] : [];
  const engine = persona?.voiceEngine || '';
  const voiceTab = engine === 'heygen' ? 'heygen' :
    engine === 'elevenlabs' && persona?.voiceId && !audioSampleList.length ? 'account' :
    engine && engine !== 'preset' ? 'clone' : 'preset';
  return {
    name: field('name'), niche: field('niche'), platform: field('platform','Instagram'),
    tone: field('tone'), visualStyle: field('visualStyle'), bio: field('bio'),
    personalityTraits: Array.isArray(traits) ? traits.join(', ') : field('personalityTraits'),
    personalitySettings: settings, companionType: field('companionType','intimate'),
    creatorVoiceRule: persona?.brandVoiceRules || (typeof draft.creatorVoiceRule === 'string' ? draft.creatorVoiceRule : ''),
    audienceType: field('audienceType'), contentGoals: field('contentGoals'), contentBoundaries: field('contentBoundaries'),
    studioStep: Math.max(0, Math.min(steps - 1, Math.trunc(Number(draft.studioStep) || 0))),
    referenceImages, identityDetails, generationsVault, audioSampleList, voiceTab,
    selectedVoiceId: persona?.voiceId || '', selectedVoiceModel: engine,
    cloneModel: voiceCloningModel(engine)?.id || 'elevenlabs', clonePreset: persona?.voiceId || '',
    voiceReferenceText: persona?.voiceReferenceText || '', selectedSavedVoiceName: persona?.voiceName || '',
    voicePrompt: persona?.voicePrompt || '', voiceLikeness: persona?.voiceLikeness ?? 85,
    voiceStability: persona?.voiceStability ?? 75, voiceStyleExaggeration: persona?.voiceStyleExaggeration ?? 20,
    voiceSpeakingSpeed: persona?.voiceSpeakingSpeed ?? 1,
  } as const;
}
