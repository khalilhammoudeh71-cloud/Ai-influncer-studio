import { personas } from '../shared/schema';
import { decodePersonality } from '../shared/personality';

// Project the conversation fields only. The video route handles its own
// selected portrait, and dialing never needs the rest of the voice library.
export const callPersonaFields = {
  clientId: personas.clientId, name: personas.name, tone: personas.tone, niche: personas.niche,
  platform: personas.platform, status: personas.status, personalityTraits: personas.personalityTraits,
  audienceType: personas.audienceType, contentBoundaries: personas.contentBoundaries, bio: personas.bio,
  brandVoiceRules: personas.brandVoiceRules, contentGoals: personas.contentGoals, personaNotes: personas.personaNotes,
  companionType: personas.companionType, voiceId: personas.voiceId, voiceEngine: personas.voiceEngine,
  updatedAt: personas.updatedAt,
};

type CallRow = Pick<typeof personas.$inferSelect, keyof typeof callPersonaFields>;

export function callPersona(row: CallRow, serialized: string | null) {
  const binding = serialized ? JSON.parse(serialized) : undefined;
  const {clientId, personalityTraits, updatedAt, voiceId, voiceEngine, companionType, ...profile} = row;
  const voiceBinding = binding && binding.voiceId === voiceId && binding.voiceEngine === voiceEngine ? binding : undefined;
  return {
    ...voiceBinding?.settings,
    ...profile,
    ...decodePersonality(personalityTraits),
    id: clientId, voiceId: voiceId || undefined, voiceEngine: voiceEngine || undefined,
    voiceBinding, voiceRevision: updatedAt.toISOString(), companionType: companionType || 'intimate',
  };
}
