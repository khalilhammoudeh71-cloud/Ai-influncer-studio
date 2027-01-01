import { isReaction, reactions, type Reaction } from '../shared/avatarReaction';

// Reuse the call's chosen reply model and conversation context. No second
// inference request, and no conversation text goes to the avatar controls.
export function createVideoReplyCue(enabled: boolean) {
  let pending: Reaction | undefined;
  const instructions = enabled ? [
    'Before the spoken dialogue, output one silent metadata tag [face=VALUE].',
    'Replace VALUE with exactly one of ' + reactions.join(', ') + '.',
    'Choose a natural response to the meaning of the latest turn in context, including indirect news, dialect, sarcasm, negation and mixed languages.',
    'For personal loss choose sad, setbacks or distress concerned, unexpected danger alarmed. For difficult news keep a compassionate, unsmiling tone even if the caller laughs nervously.',
    'Use the outcome, not isolated words. Recovery or a false alarm merits relieved, even after a scare. If danger returns, show concern immediately. A hospital job offer is good news.',
    'For a fresh punchline, comic reversal or absurd interruption choose amused and react to the funny detail before riffing on it. Do not replay the laugh for a quote, a request for recall, embarrassment or nervous laughter.',
    'Recognize jokes, sarcasm, hypotheticals and quotes. Choose skeptical for doubtful claims, shy for bashful amusement, warm for affection. Follow the same topic through short follow-ups. Move on when the subject changes. Use neutral if unclear.',
    'Open with a short, complete thought that fits what the caller just said. Vary the rhythm. Let a moment stand without forcing a follow-up question or repeating a reassurance.',
    'After the tag write only the spoken response. Never repeat or describe the tag.',
  ].join(' ') : '';
  return {
    instructions,
    // A rejected draft or provider retry must not lend its cue to another reply.
    attempt() {
      pending = undefined;
      if (!enabled) return {};
      return {
        onFirstPhrase(raw: string) {
          const value = raw.match(/^\s*\[face\s*=\s*([a-z]+)\s*\]/i)?.[1]?.toLowerCase();
          if (isReaction(value)) pending = value;
        },
      };
    },
    take() {
      const cue = pending;
      pending = undefined;
      return cue;
    },
  };
}
