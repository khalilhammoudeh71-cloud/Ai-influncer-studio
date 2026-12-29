export const deliveryTraits = [
  ['emotion', 'Emotional intensity', 'Subtle', 'Vivid'],
  ['expression', 'Expressiveness', 'Even pitch', 'Varied pitch'],
  ['stability', 'Stability', 'Spontaneous', 'Steady tone'],
  ['warmth', 'Warmth', 'Reserved', 'Affectionate'],
  ['reactions', 'Natural reactions', 'Minimal', 'Frequent'],
] as const;

export type GrokDelivery = Partial<Record<typeof deliveryTraits[number][0], number>> & {
  speed?: number;
  reasoning?: 'high' | 'none';
};

export const conversationalDelivery: GrokDelivery = {
  emotion: 80, expression: 85, stability: 65, warmth: 85, reactions: 75, speed: 1.1, reasoning: 'high',
};

export function normalizeGrokDelivery(value: unknown): GrokDelivery | undefined {
  if (!value || typeof value !== 'object') return;
  const input = value as GrokDelivery;
  const result: GrokDelivery = {};
  for (const [key] of deliveryTraits) {
    const level = input[key];
    if (typeof level === 'number' && level >= 0 && level <= 100) result[key] = Math.round(level);
  }
  if (typeof input.speed === 'number' && input.speed >= 0.7 && input.speed <= 1.5) result.speed = input.speed;
  if (input.reasoning === 'high' || input.reasoning === 'none') result.reasoning = input.reasoning;
  return Object.keys(result).length ? result : undefined;
}

export function grokDeliveryInstructions(settings?: GrokDelivery) {
  if (!settings) return '';
  const cues = deliveryTraits.flatMap(([key, label, low, high]) => {
    const level = settings[key];
    return level === undefined ? [] : [label + ' ' + level + '/100 (0 = ' + low + ', 100 = ' + high + ').'];
  });
  if (!cues.length) return '';
  return '\nFine-tune the voice preset with these delivery preferences. ' + cues.join(' ') +
    ' Match the emotional intensity to the topic. Vary emphasis within phrases while keeping the same speaker and accent across turns. Use brief reactions only where natural. Never read these settings aloud.';
}
