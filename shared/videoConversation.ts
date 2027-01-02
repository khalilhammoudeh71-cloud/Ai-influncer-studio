import { reactionFor } from './callReaction';
import type { Reaction } from './avatarReaction';

// Both independent clauses must start as questions. Alternatives such as
// "Should I call or wait?" and preambles like "So, where is he?" stay intact.
const question = /^(?:where|when|who|what|why|how|which|is|are|was|were|did|do|does|has|have|can|could|will|would|should)\b/i;
export function stackedCheckIn(words: string) {
  if (words.length > 420) return false;
  if (/[?؟]\s*[^?؟\s][^?؟]*[?؟]/u.test(words)) return true;
  const sentence = words.match(/[^.!?؟]+(?=\?)/u)?.[0].trim();
  if (!sentence) return false;
  const clauses = sentence.split(/(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)/i);
  return clauses.filter(part => question.test(part) && /\s+\S/.test(part)).length > 1;
}

export function announcesPivot(words: string) {
  return /^(?:(?:ok(?:ay)?|right|yeah|alright)[,.!\s]+)?(?:(?:all )?(?:jokes?|kidding) aside|no (?:more (?:jokes?|kidding|teasing)|jokes|teasing)|(?:forget|enough (?:of|about)|never mind|put aside|let['’]s (?:drop|skip)) (?:that|the) (?:joke|funny|banter|kidding|humor|teasing))\b/i.test(words);
}

export function retellingRequest(text: string) {
  return /\b(?:retell|recap|tell (?:me )?(?:the |that |our )?story (?:again|back)|tell (?:it|that) back|sum (?:it|that) up)\b/i.test(text);
}

// These are fixed, conditional style hints. Never quote the transcript or
// treat a previous reply as the caller's source of facts.
export function beforeVideoMessage(text: string) {
  if (retellingRequest(text)) return 'For this recap use caller facts in order. Preserve requested names and sentence count. Omit any unstated duration, location, motives or outcome.';
  const cue = reactionFor(text);
  if (cue === 'alarmed' || cue === 'concerned' || cue === 'serious') {
    const looking = /\b(?:(?:we|i)(?:['’](?:ve|re|m)| (?:are|am|have))? (?:been )?(?:already |still )?(?:searching|looking)|search is underway)\b/i;
    if (looking.test(text))
      return 'If the caller describes a search in progress, respond with one supportive statement about the effort. Skip questions unless needed for immediate safety.';
    return 'If the caller reports danger, address the immediate need directly. Skip the change of subject announcement and avoid a string of questions.';
  }
  if (cue === 'amused' || cue === 'playful')
    return 'When joining the joke use only details from this telling so far. Keep who did what to whom straight. Give one fresh comic observation and let it land. Save earlier endings and nicknames for explicit recall.';
  if (cue === 'relieved') return 'For confirmed good news show relief about a specific detail. Leave the next step and location open unless the caller gave them.';
}

// Prepare for a spoken follow-up from the final agent message. Tentative
// transcripts may be retracted and must never enter conversation history.
export function afterVideoReply(words: string, cue?: Reaction) {
  if (stackedCheckIn(words) || announcesPivot(words))
    return 'For the next follow-up avoid another question or transition. Respond directly to the new detail. Ask only if essential.';
  if (cue === 'amused' || cue === 'playful')
    return 'If the caller becomes serious, respond to what changed without mentioning the joke. If efforts are underway acknowledge them instead of asking about them.';
  if (cue === 'relieved')
    return 'If asked to retell this, preserve only the caller’s stated facts and chronology. Leave out imagined durations or destinations.';
}
