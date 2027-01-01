import { isReaction, type Reaction } from '../../shared/avatarReaction';

// v3 tags are vocal directions. Use them for the face before saving the
// dialogue. Preserve user text, links and unrecognized bracketed content.
const voiceTags = new Map<string, Reaction | undefined>([
  ['laughs','amused'], ['laughing','amused'], ['chuckles','amused'], ['giggles','amused'],
  ['happy','excited'], ['warmly','warm'], ['worried','concerned'], ['shocked','surprised'],
  ['sorrowful','sad'], ['reassuring',undefined], ['soft',undefined], ['softly',undefined],
  ['gentle',undefined], ['gently',undefined], ['sighs',undefined], ['whispers',undefined],
  ['slow',undefined], ['slowly',undefined], ['pause',undefined], ['short pause',undefined],
  ['long pause',undefined], ['quickly',undefined], ['calm',undefined], ['thoughtful',undefined],
]);
export function hostedDelivery(message: string) {
  let reaction: Reaction | undefined;
  const text = message.replace(/\[([a-z ]{1,24})\](?!\()[ \t]*/gi,(match, value: string) => {
    const key = value.toLowerCase().trim();
    if (isReaction(key)) reaction ??= key;
    else if (voiceTags.has(key)) reaction ??= voiceTags.get(key);
    else return match;
    return '';
  }).trim();
  return { text, reaction };
}
