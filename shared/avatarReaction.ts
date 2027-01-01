export const reactions = [
  'neutral', 'relieved', 'skeptical', 'shy', 'warm', 'amused', 'playful', 'surprised', 'excited', 'curious', 'alarmed', 'concerned', 'sad', 'serious',
] as const;
export type Reaction = typeof reactions[number];
// Attention comes from actual speech activity, never from model text.
export type AvatarCue = Reaction | 'attentive';
export function isReaction(value: unknown): value is Reaction {
  return typeof value === 'string' && reactions.some(cue => cue === value);
}
