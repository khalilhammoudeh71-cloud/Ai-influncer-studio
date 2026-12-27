import type {Persona} from '../types';

// Only carry over the character. Voice ownership, chat history and created media stay with the original.
export function duplicatePersona(source:Persona,existing:Persona[]):Persona {
  const {niche,tone,platform,avatar,referenceImage,identityReferences,additionalReferenceImages,
    alternateReferenceImage,personalityTraits,personalitySettings,visualStyle,audienceType,contentBoundaries,
    bio,brandVoiceRules,contentGoals,personaNotes,faceDescriptor,naturalLook,identityLock,companionType}=source;
  const names=new Set(existing.map(p=>p.name.toLowerCase()));
  const base=source.name+' copy';
  let name=base;
  for(let i=2;names.has(name.toLowerCase());i++) name=base+' '+i;
  return structuredClone({id:crypto.randomUUID(),name,status:'Draft',niche,tone,platform,avatar,referenceImage,
    identityReferences,additionalReferenceImages,alternateReferenceImage,personalityTraits,personalitySettings,
    visualStyle,audienceType,contentBoundaries,bio,brandVoiceRules,contentGoals,personaNotes,faceDescriptor,
    naturalLook,identityLock,companionType});
}
