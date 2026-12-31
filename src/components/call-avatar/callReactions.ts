import { isReaction, type Reaction } from '../../../shared/avatarReaction';
import { inferVoiceEmotion, type VoiceEmotion } from '../../../shared/voiceDelivery';

// Match a situation involving the caller, not a standalone word like
// "police". Keep negations and unrelated searches out of the alarm cue.
function immediateAlarm(text: string) {
  return /\b(?:police|cops)\s+(?:are\s+)?(?:looking for|searching for|after|chasing|following)\s+(?:me|us)\b/.test(text)
    || /\b(?:(?:someone|somebody|a stranger) is (?:chasing|following|threatening) me|i(?:'m| am) (?:being followed|in danger)|i just got (?:robbed|mugged))\b/.test(text)
    || /(?:الشرط[ةه]|البوليس|الدرك|الامن)\s+(?:عم\s+|قاعدين\s+)?(?:[بتين]{1,2}(?:دور|فتش|بحث)(?:وا?|ون)?\s+(?:علي[اي]?|علينا|عني|عنا)|[بتين]{1,2}لاحق(?:و)?(?:ني|نا)|وراي[اي]?|ورانا)(?!\p{L})/u.test(text)
    || /(?:في (?:حدا|حد|شخص) (?:عم )?[بي]{1,2}(?:لحقني|لاحقني|هددني)|انا (?:بخطر|في خطر)|انسرقت|تعرضت لاعتداء)(?!\p{L})/u.test(text);
}

// Keep words local to the conversation. Only an enumerated cue leaves this module.
export function reactionFor(input: string): Reaction {
  const text = input.slice(-1800).toLowerCase().replace(/’/g, "'")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ');
  if (immediateAlarm(text)) return 'alarmed';
  if (/\b(?:passed away|died|funeral|heartbroken|grieving|devastated|miss (?:him|her|them)|lost my (?:dog|cat|friend|mom|dad|wife|husband)|(?:feel|so|very|really|i'm|am) sad|in tears)\b|💔|😢|😭|توفي|وفاة|زعلان|حزين|الله يرحم/.test(text)) return 'sad';
  if (/\b(?:not (?:that |even |very )?(?:funny|a joke|kidding|joking)|no laughing|stop (?:smiling|laughing)|seriously|serious|no joke)\b|(?:مش|مو) (?:مضحك|مزح)|بجد|بلا مزح/.test(text)) return 'serious';
  if (/\b(?:bad news|hospital|accident|hurt|worried|anxious|scared|afraid|upset|terrible|struggling|angry|frustrated|lost my job|failed|rejected|laid off|did(?:n't| not) (?:win|get|pass)|not (?:so |very )?(?:good|happy|okay|ok|fine|great)|i'm sorry to hear)\b|😟|😡|خايف|قلقان|تعبان|مريض|خبر (?:سيء|سيئ|عاطل)|(?:مش|مو) (?:مبسوط|فرحان|منيح|كويس|بخير|حلو)|(?:ب?ال|عال)مستشفى|صار (?:معي |معنا )?حادث|خسرت شغلي|فقدت شغلي|انطردت من الشغل/.test(text)) return 'concerned';
  if (/\b(?:ha(?:ha)+|lol|lmao|hilarious|cracked me up|very funny|so funny|that's funny|can't stop laughing|made me laugh|laughing so hard)\b|😂|🤣|ههه+|ضحكتني|بموت من الضحك/.test(text)) return 'amused';
  if (/\b(?:i (?:just )?(?:won|got the job|got promoted|passed|got engaged)|we (?:won|did it)|great news|good news|amazing|thrilled|so happy|fantastic|proud of you|congrats|celebrate)\b|🎉|🥳|نجحت|مبسوط|فرحان|خبر حلو|فزت/.test(text)) return 'excited';
  if (/\b(?:surprise[ds]?|shock(?:ed|ing)?|wow|no way|you won't believe|didn't expect|unexpected|guess what|unbelievable)\b|😮|😲|🤯|معقول|مش مصدق|يا الهي|مفاجاة/.test(text)) return 'surprised';
  if (/\b(?:just kidding|teasing|kidding around|gotcha|cheeky)\b|😉|😜|بمزح/.test(text)) return 'playful';
  if (/\b(?:thank you|i appreciate|love you|that's sweet|so kind|made my day|lovely)\b|❤️|🥰|شكرا|بحبك/.test(text)) return 'warm';
  if (/\b(?:i wonder|curious|tell me more|what happened next|how come|what was that like|interesting)\b|🤔|احكيلي اكتر|شو صار/.test(text)) return 'curious';
  const tone = inferVoiceEmotion(text);
  return tone === 'comforting' ? 'concerned' : tone;
}

function distress(cue: Reaction) {
  return cue === 'sad' || cue === 'concerned' || cue === 'serious' || cue === 'alarmed';
}

type Publisher = (cue: Reaction, signal: AbortSignal) => Promise<void>;

export function createCallReactions() {
  let enabled = false;
  let listening: Reaction = 'neutral';
  let current: Reaction = 'neutral';
  let playing = false;
  let interpreted: Reaction | undefined;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let interim: ReturnType<typeof setTimeout> | undefined;
  let pendingPreview: Reaction | undefined;
  let publish: (() => void) | undefined;
  let detach: (() => void) | undefined;

  function clearPreview() {
    clearTimeout(interim);
    pendingPreview = undefined;
  }
  function resetAfter(ms: number) {
    clearTimeout(settle);
    settle = setTimeout(() => {
      interpreted = undefined;
      current = listening = 'neutral';
      publish?.();
    }, ms);
  }
  function show(cue: Reaction) {
    current = cue;
    publish?.();
    if (!playing) resetAfter(12000);
  }
  function respond(cue: Reaction): Reaction {
    // A short acknowledgement should not overwrite empathy with a smile.
    if (distress(listening)) {
      if (cue === 'sad' || cue === 'alarmed') return cue;
      if (listening === 'serious' && cue === 'concerned') return cue;
      return listening;
    }
    if (distress(cue)) return cue;
    return interpreted ?? (cue === 'neutral' ? listening : cue);
  }
  function tone(cue: Reaction): VoiceEmotion {
    if (cue === 'alarmed' || cue === 'sad' || cue === 'concerned') return 'comforting';
    return cue;
  }
  return {
    active: () => enabled,
    enable(value: boolean) {
      detach?.();
      enabled = value;
      clearPreview();
      clearTimeout(settle);
      interpreted = undefined;
      current = listening = 'neutral';
      playing = false;
    },
    attach(send: Publisher) {
      detach?.();
      const controller = new AbortController();
      let last: Reaction | undefined = 'neutral';
      let busy = false;
      async function flush() {
        if (busy || controller.signal.aborted || last === current) return;
        busy = true;
        const sent = current;
        try {
          await send(sent, controller.signal);
          last = sent;
        } catch {
          // A failed update can leave only one of the two prompts applied.
          // Retry on the next change, never delay speech or reconnect the call.
          last = undefined;
        } finally {
          busy = false;
          if (sent !== current && !controller.signal.aborted) void flush();
        }
      }
      publish = () => { void flush(); };
      publish();
      const stop = () => {
        controller.abort();
        if (detach !== stop) return;
        detach = publish = undefined;
        clearPreview();
        clearTimeout(settle);
        playing = false;
        interpreted = undefined;
        current = listening = 'neutral';
      };
      detach = stop;
      return stop;
    },
    preview(text: string, caller = true) {
      if (!enabled || !text.trim()) return;
      const cue = reactionFor(text);
      if (cue === pendingPreview) return;
      clearPreview();
      if (cue === 'neutral') return;
      pendingPreview = cue;
      // Ignore unstable single partials, e.g. a negation arriving a beat later.
      interim = setTimeout(() => {
        pendingPreview = undefined;
        if (caller) {
          interpreted = undefined;
          listening = cue;
        }
        show(caller ? cue : respond(cue));
      }, 220);
    },
    listen(text: string) {
      if (!enabled) return;
      clearPreview();
      interpreted = undefined;
      listening = reactionFor(text);
      show(listening);
    },
    interpret(value: unknown) {
      // The chosen reply model can catch implicit meaning once it has the
      // entire turn. Keep clear distress ahead of a cheerful acknowledgement.
      if (!enabled || !isReaction(value)) return;
      if (distress(listening) && (!distress(value) || listening === 'alarmed' || listening === 'sad')) return;
      clearPreview();
      interpreted = listening = value;
      show(value);
    },
    reply(text: string, present = true): VoiceEmotion | undefined {
      if (!enabled) return;
      const cue = respond(reactionFor(text));
      if (present) {
        clearPreview();
        show(cue);
      }
      return tone(cue);
    },
    playback(active: boolean) {
      if (!enabled) return;
      playing = active;
      if (active) clearTimeout(settle);
      else resetAfter(1600);
    },
  };
}
export type CallReactions = ReturnType<typeof createCallReactions>;
