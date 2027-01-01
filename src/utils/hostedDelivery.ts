import { isReaction, type Reaction } from '../../shared/avatarReaction';

// v3 tags are vocal directions. Use them for the face before saving the
// dialogue. Preserve user text, links and unrecognized bracketed content.
const voiceTags = new Map<string, Reaction | undefined>([
  ['laughs','amused'], ['laughing','amused'], ['chuckles','amused'], ['giggles','amused'],
  ['laugh','amused'], ['chuckling','amused'], ['giggle','amused'], ['laughs softly','amused'],
  ['starts laughing','amused'], ['laughs harder','amused'],
  ['gasps','surprised'], ['astonished','surprised'], ['shocked','surprised'], ['delighted','excited'],
  ['sighs in relief','relieved'], ['concern','concerned'], ['anxious','concerned'], ['somber','sad'],
  ['happy','excited'], ['warmly','warm'], ['worried','concerned'],
  ['sorrowful','sad'], ['reassuring',undefined], ['soft',undefined], ['softly',undefined],
  ['gentle',undefined], ['gently',undefined], ['sighs',undefined], ['whispers',undefined],
  ['slow',undefined], ['slowly',undefined], ['pause',undefined], ['short pause',undefined],
  ['long pause',undefined], ['quickly',undefined], ['calm',undefined], ['thoughtful',undefined],
]);
export function hostedDelivery(message: string) {
  let reaction: Reaction | undefined;
  const text = message.replace(/\[([a-z ]{1,24})\](?!\()[ \t]*/gi,(match, value: string) => {
    const key = value.toLowerCase().trim();
    if (!isReaction(key) && !voiceTags.has(key)) return match;
    const cue = isReaction(key) ? key : voiceTags.get(key);
    // A late serious cue can correct a light opener. Never let a warm
    // closing tag turn visible worry into a grin.
    if (!reaction || cue === 'alarmed' || cue === 'sad' || cue === 'concerned' || cue === 'serious' ||
        (cue === 'amused' && (reaction === 'warm' || reaction === 'playful' || reaction === 'excited'))) reaction = cue;
    return '';
  }).trim();
  return { text, reaction };
}
