import { clamp, type SpeechPose } from './motion';

// Measure travel against both the lips and the face. A wide smile in the
// reference shouldn't give the speaker a proportionally larger jaw.
export function lipMotion(
  pose: SpeechPose, speaking: number, resting: number, width: number, face: number,
) {
  const travel = Math.min(.22 * width, .089 * face);
  const vowel = travel * pose.open * (1 - .15 * pose.round);
  const separation = width * (.016 * pose.wide + .012 * pose.bite);
  const gap = Math.min(travel, vowel + separation) * (1 - pose.seal);
  const neutral = 1 - clamp(speaking);
  return {
    gap: gap + resting * neutral,
    travel: gap - Math.min(resting, .22 * width) * (1 - neutral),
    neutral,
  };
}
