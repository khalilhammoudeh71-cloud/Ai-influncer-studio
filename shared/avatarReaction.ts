export const reactions = [
  'neutral', 'relieved', 'skeptical', 'shy', 'warm', 'amused', 'playful', 'surprised', 'excited', 'curious', 'alarmed', 'concerned', 'sad', 'serious',
] as const;
export type Reaction = typeof reactions[number];
export function isReaction(value: unknown): value is Reaction {
  return typeof value === 'string' && reactions.some(cue => cue === value);
}
