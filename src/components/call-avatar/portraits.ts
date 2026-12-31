import { selectIdentityReferences, type IdentityPersona } from '../../../shared/personaIdentitySet';
import { portraitKey, portraitOptions } from '../../utils/avatarPortrait';

export type CallFace = IdentityPersona & { id: string; name: string };

// Keep the agent's visual identity independent from the persona used for studio tasks.
export function agentCallFace(custom: string, selected?: CallFace): CallFace | undefined {
  if (custom) return { id: 'super-agent-photo', name: 'Super Agent', referenceImage: custom };
  return selected?.id === 'empty' ? undefined : selected;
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
