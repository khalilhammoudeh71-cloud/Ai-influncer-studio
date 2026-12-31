import { selectIdentityReferences, type IdentityPersona } from '../../../shared/personaIdentitySet';
import { portraitKey, portraitOptions } from '../../utils/avatarPortrait';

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
