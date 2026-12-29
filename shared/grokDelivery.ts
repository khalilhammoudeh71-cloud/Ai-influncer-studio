export const replyStyles = {
  candid: 'Answer the actual question first. Use frank, everyday words. Avoid unnecessary euphemisms, lectures, moral judgments and canned disclaimers.',
  lively: 'React to the specific news in your opening words. Use lively, affectionate language, short exclamations and varied sentence lengths. Let playful moments sound spontaneous.',
  calm: 'Use quiet, understated wording. Give one thought at a time, with short sentences and no dramatic exclamations.',
  warm: 'Acknowledge something specific the caller said. Use gentle, friendly wording and contractions. Avoid generic reassurance.',
};

export type GrokDelivery = {
  style?: keyof typeof replyStyles;
  tone?: number;
  speed?: number;
  reasoning?: 'high' | 'none';
};

export const conversationalDelivery: GrokDelivery = {
  style: 'lively', tone: 0, speed: 1.1, reasoning: 'high',
};

export function normalizeGrokDelivery(value: unknown): GrokDelivery | undefined {
  if (!value || typeof value !== 'object') return;
  const input = value as GrokDelivery & { emotion?: number; warmth?: number };
  const result: GrokDelivery = {};
  if (typeof input.style === 'string' && Object.prototype.hasOwnProperty.call(replyStyles, input.style)) result.style = input.style;
  // Old sliders described intent. Never translate emotional warmth into audio EQ.
  else if (typeof input.emotion === 'number' && input.emotion >= 0 && input.emotion <= 100) {
    if (input.emotion >= 70) result.style = 'lively';
    else if (input.emotion <= 30) result.style = 'calm';
    else if (typeof input.warmth === 'number' && input.warmth >= 70) result.style = 'warm';
  }
  if (typeof input.tone === 'number' && input.tone >= -10 && input.tone <= 10) result.tone = Math.round(input.tone);
  if (typeof input.speed === 'number' && input.speed >= 0.7 && input.speed <= 1.5) result.speed = input.speed;
  if (input.reasoning === 'high' || input.reasoning === 'none') result.reasoning = input.reasoning;
  return Object.keys(result).length ? result : undefined;
}

export function grokDeliveryInstructions(settings?: GrokDelivery) {
  return settings?.style ? '\nCurrent reply style for the next turn and onward. ' + replyStyles[settings.style] : '';
}
