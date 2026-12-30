import type { CloneResult } from '../../shared/personaVoiceLifecycle';

export const callEngines = { elevenlabs: 'ElevenLabs', 'grok-tts': 'Grok', 'minimax-clone': 'MiniMax' };
export type CallEngine = keyof typeof callEngines;
const words = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[,.!?-]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

// Only direct first-person requests in a final caller turn can start a new sample.
// Neither a plan, a typed message nor the initial command authorizes an upload.
export function requestedCallClone(text: string): CallEngine | undefined {
  const request = words(text)
    .replace(/ (?:from|on|during) this (?:call|conversation) (with|using) /, ' $1 ')
    .replace(/^(?:(?:hey|super agent|okay|ok|yeah|um|uh|please) )+/, '')
    .replace(
      /^(?:(?:can|could|would|will) you|i (?:want|need|would like) (?:you )?to|id like (?:you )?to|lets|help me|please help me) (?:please )?/,
      ''
    )
    .replace(
      /(?: (?:please|now|right now|for me|from this call|during this call|on this call|from this conversation))+$/,
      ''
    );
  const match = request.match(
    /^(?:clone my (?:own )?voice|(?:make|create|record) (?:me )?a (?:clone of my voice|voice clone of (?:my voice|me))|(?:make|create) my voice clone)(?: for me)?(?: (?:with|using|on) (eleven ?labs|11 ?labs|grok|mini ?max))?$/
  );
  if (!match) return;
  const engine = match[1]?.replace(' ', '');
  return engine === 'grok' ? 'grok-tts' : engine === 'minimax' ? 'minimax-clone' : 'elevenlabs';
}

export function cloneDecision(answer: { text?: unknown; needsConfirmation?: unknown }) {
  if (typeof answer?.text !== 'string') return 'unclear';
  const value = words(answer.text);
  if (/\b(?:cancel|no|dont|stop|discard|never|wait|nevermind|not)\b/.test(value)) return 'cancel';
  if (answer.needsConfirmation !== false || answer.text.includes('?')) return 'unclear';
  return /^(?:yes (?:please )?(?:clone my voice|create my voice clone)|i confirm (?:this is my voice|clone my voice)|confirm voice clone)(?: please)?$/.test(
    value
  )
    ? 'approve'
    : 'unclear';
}

export type CaptureKind = 'sample' | 'decision';
export const sampleMinimum = 15;
// Duration follows received PCM, so a stalled tab or a stalled device can't meet
// the minimum just by waiting. Keep a short lead-in and trim the closing pause.
export class SampleMeter {
  private elapsed = 0;
  private first = -1;
  private last = 0;
  private audible = 0;
  constructor(private kind: CaptureKind) {}
  frame(pcm: Float32Array, rate: number) {
    let energy = 0;
    for (const value of pcm) energy += value * value;
    const seconds = pcm.length / rate;
    if (energy / pcm.length > 0.004 ** 2) {
      if (this.first < 0) this.first = this.elapsed;
      this.audible += seconds;
      this.last = this.elapsed + seconds;
    }
    this.elapsed += seconds;
    const answer = this.kind === 'decision';
    const length = this.first < 0 ? 0 : this.last - this.first;
    const ready = answer ? this.audible >= 0.22 : length >= sampleMinimum && this.audible >= 7;
    const quiet = this.elapsed - this.last;
    const limit = this.elapsed >= (answer ? 10 : 60);
    const done = ready && (quiet >= (answer ? 1.1 : 2) || limit);
    return {
      done,
      expired: !done && (limit || quiet >= (answer ? 8 : 10)),
      ready,
      seconds: Math.floor(length),
      end: this.elapsed * 1000,
      start: Math.max(0, this.first - 0.25) * 1000,
      trim: (this.last + 0.3) * 1000,
    };
  }
}

export function describeClone(engine: CallEngine, result: CloneResult) {
  const label = callEngines[engine];
  if (result.status === 'ready' && result.voiceId)
    return {
      text: '“' + result.name + '” is ready in your ' + label + ' voices. Your call voice is unchanged.',
      pending: false,
    };
  if (result.status === 'failed')
    return { text: result.message || label + ' could not create this voice.', pending: false };
  if (result.status === 'verification_required')
    return {
      text:
        label +
        ' needs speaker verification before you can use “' +
        result.name +
        '”. ' +
        (result.message || 'Check your ' + label + ' account.'),
      pending: true,
    };
  if (result.status === 'processing' || result.status === 'submitting')
    return { text: label + ' is still processing “' + result.name + '”.', pending: true };
  return {
    text: label + ' hasn’t confirmed the clone. Check your saved voices before trying again.',
    pending: true,
  };
}
