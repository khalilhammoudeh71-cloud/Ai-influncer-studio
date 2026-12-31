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
    'Distinguish real distress from a joke, a quote or a problem that is resolved. Move on when the subject changes. Use neutral if unclear.',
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
