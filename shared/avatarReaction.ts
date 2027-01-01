export const reactions = [
  'neutral', 'relieved', 'skeptical', 'shy', 'warm', 'amused', 'playful', 'surprised', 'excited', 'curious', 'alarmed', 'concerned', 'sad', 'serious',
] as const;
export type Reaction = typeof reactions[number];
// Listening and speaking postures come from speech activity, never from model text.
export type AvatarCue = Reaction | 'attentive' | 'conversational';
// The client can select only a bounded variation of a server-defined pose.
export const poseCount = 3;
export function isReaction(value: unknown): value is Reaction {
  return typeof value === 'string' && reactions.some(cue => cue === value);
}
