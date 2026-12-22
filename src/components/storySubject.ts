import type { Persona } from '../types';
import { ANONYMOUS_PERSONA } from '../utils/anonymousPersona';

const excludePeople = /\b(?:(?:no|without|exclude|avoid)\s+(?:(?:any|a|visible|human|the|active)\s+)*(?:people|persons?|humans?|characters?|figures?|persona|models?)|(?:object|product|landscape|scenery)[ -]only|people-free|nobody)\b/i;

export function storySubject(description: string, persona: Persona) {
  if (excludePeople.test(description)) return { persona: ANONYMOUS_PERSONA, identityLock: false };
  return { persona, identityLock: true };
}
