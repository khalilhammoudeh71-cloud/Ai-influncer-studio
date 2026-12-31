import { selectIdentityReferences, type IdentityPersona } from '../../../shared/personaIdentitySet';
import { currentPortrait, portraitKey, portraitOptions } from '../../utils/avatarPortrait';

export type CallFace = IdentityPersona & { id: string; name: string };

// Keep the agent's visual identity independent from the persona used for studio tasks.
export function agentCallFace(custom: string, selected?: CallFace): CallFace | undefined {
  if (custom) return { id: 'super-agent-photo', name: 'Super Agent', referenceImage: custom };
  return selected?.id === 'empty' ? undefined : selected;
}

// A call uses one photo. The approved portrait list may also include older
// angles, but those must never silently replace a newly selected primary.
export function callPhoto(face?: CallFace, agent = false) {
  const persona = face?.id === 'empty' ? undefined : face;
  return currentPortrait(callPortraits(persona, agent), persona?.referenceImage || persona?.avatar || '') || undefined;
}

export function callPortraits(persona?: IdentityPersona, agent = false) {
  if (!persona) return agent ? ['/sample_persona_portrait.jpg'] : [];
  if (persona.identityReferences === undefined) {
    return portraitOptions([
      persona.referenceImage,
      persona.avatar,
      persona.alternateReferenceImage,
      ...(persona.additionalReferenceImages ?? []),
    ]).slice(0, 3);
  }
  const selected = selectIdentityReferences(persona, '', 'avatar').map((r) => r.image);
  const main = persona.identityReferences.find(
    (r) =>
      r.approved === true &&
      !!r.image &&
      !!persona.referenceImage &&
      portraitKey(r.image) === portraitKey(persona.referenceImage),
  );
  return portraitOptions([main?.image, ...selected]).slice(0, 3);
}
