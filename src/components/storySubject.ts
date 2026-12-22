import type { Persona } from '../types';
import { ANONYMOUS_PERSONA } from '../utils/anonymousPersona';

const excludePeople = /\b(?:(?:no|without|exclude|avoid)\s+(?:(?:any|a|visible|human|the|active)\s+)*(?:people|persons?|humans?|characters?|figures?|persona|models?)|(?:object|product|landscape|scenery)[ -]only|people-free|nobody)\b/i;

export function storySubject(description: string, persona: Persona) {
  if (excludePeople.test(description)) return { persona: ANONYMOUS_PERSONA, identityLock: false };
  return { persona, identityLock: true };
}

export function storyReference(
  frames: readonly { referenceKey?: string; result?: { imageUrl: string }; imageFailed?: boolean }[],
  index: number,
  key: string,
) {
  return frames.slice(0, index).find(frame =>
    !frame.imageFailed && frame.referenceKey === key && frame.result?.imageUrl
  )?.result?.imageUrl;
}

export function continuationPrompt(description: string, excludePeople: boolean) {
  return [
    'Create the next photograph in this sequence. Use the supplied photo as the visual reference for the same subject.',
    'Preserve its exact proportions, colors, materials, distinctive markings and number of parts. Keep the photographic style.',
    'Recompose the scene with a new camera position. Change the action, surroundings and lighting as requested. Do not copy the original composition.',
    'The new scene takes priority over any conflicting details. Return one photograph without captions or panels.',
    description,
    excludePeople ? 'Keep the scene unoccupied. No people, faces or silhouettes.' : '',
  ].filter(Boolean).join(' ');
}
