// Closed set of spoken portrait shortcuts. The preview and server both derive
// the same complete description from the final caller turn.
const scenes = new Map([
  ['at the beach', 'on the beach at golden hour'],
  ['in the park', 'in a sunny park'],
  ['at a cafe', 'at a café in warm window light'],
  ['at a café', 'at a café in warm window light'],
  ['in the city', 'on a city street at dusk'],
  ['at home', 'at home in soft daylight'],
  ['smiling', 'smiling in soft daylight'],
  ['at sunset', 'outdoors at sunset'],
]);

export function callPortrait(turn: string) {
  if (turn.length > 1600) return null;
  const phrase = turn.trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/^(?:(?:before that|yeah|yes|ok(?:ay)?|hey|uh+|um+|please)[,.!]* )+/u, '')
    .replace(/^(?:i (?:want|need) you to|(?:can|could|would|will) you) (?:please )?/u, '')
    .replace(/\b(selfie|portrait) of (?:yourself|you)\b/u, '$1')
    .replace(/(?:,? please)?[.!?]*$/u, '');
  const match = /^(?:send|give|show|generate|create|make|render|take|snap)(?: me)? (?:an? |one |your |the )?(selfie|portrait|profile picture|profile photo|(?:image|picture|photo) of (?:you|yourself))(?: ((?!using ).+?))?(?: using (seedream 5\.5|gpt image 2\.6 flare))?$/u.exec(phrase);
  if (!match) return null;
  const scene = match[2] ? scenes.get(match[2]) : 'in soft natural light';
  if (!scene) return null;
  const framing = match[1] === 'selfie' ? 'Candid selfie' : 'Head and shoulders portrait';
  const requestedModel = match[3] ? (match[3].startsWith('seedream') ? 'Seedream 5.5' : 'GPT Image 2.6 Flare') : null;
  return {kind: 'image' as const, prompt: `${framing} of you ${scene}, wearing a casual crewneck sweater. Use your current profile picture as the identity reference.`, requestedModel};
}
