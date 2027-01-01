import { isReaction, poseCount, type AvatarCue, type Reaction } from '../../../shared/avatarReaction';
import { inferVoiceEmotion, type VoiceEmotion } from '../../../shared/voiceDelivery';

// Match a situation involving the caller, not a standalone word like
// "police". Keep negations and unrelated searches out of the alarm cue.
function immediateAlarm(text: string) {
  return /\b(?:police|cops)\s+(?:are\s+)?(?:looking for|searching for|after|chasing|following)\s+(?:me|us)\b/.test(text)
    || /\b(?:(?:someone|somebody|a stranger) is (?:chasing|following|threatening) me|i(?:'m| am) (?:being followed|in danger)|i (?:just )?got (?:robbed|mugged))\b/.test(text)
    || /(?:الشرط[ةه]|البوليس|الدرك|الامن)\s+(?:عم\s+|قاعدين\s+)?(?:[بتين]{1,2}(?:دور|فتش|بحث)(?:وا?|ون)?\s+(?:علي[اي]?|علينا|عني|عنا)|[بتين]{1,2}لاحق(?:و)?(?:ني|نا)|وراي[اي]?|ورانا)(?!\p{L})/u.test(text)
    || /(?:في (?:حدا|حد|شخص) (?:عم )?[بي]{1,2}(?:لحقني|لاحقني|هددني)|انا (?:بخطر|في خطر)|انسرقت|تعرضت لاعتداء)(?!\p{L})/u.test(text);
}

// A concrete threat overrides a playful tone, even if the caller is
// laughing nervously. Do not match ordinary uses of "missing" or "lost".
function activeDanger(part: string) {
  return /\b(?:ran|darted|walked|rushed|stepped) (?:right |straight )?(?:out )?into (?:oncoming )?traffic\b/.test(part)
    || /\b(?:got|was|were) (?:just )?hit by (?:a |an |the )?(?:car|truck|bus|motorcycle)\b/.test(part)
    || /\b(?:i|he|she|they|my \w+|our \w+) (?:can't breathe(?! (?:from )?laughing)|(?:isn't|aren't|stopped|is not|are not) breathing|won't wake up|is unconscious)\b/.test(part)
    || /\b(?:he|she|they|(?:my|our|the) (?:child|kid|son|daughter|friend|dog|cat|puppy|kitten|bird|parrot|pet|sister|brother|mom|dad))(?:'s|'re| is| are| went| has gone| have gone) (?:still )?missing(?! (?:you|me|the|a|an|my|his|her|its|their|us|him|them|school|work)\b)\b/.test(part)
    || /\b(?:can't|cannot|couldn't) find (?:my|our) (?:dog|cat|puppy|kitten|bird|parrot|pet|child|kid|son|daughter)\b/.test(part)
    || /(?:ابني|بنتي|كلبي|قطتي|اخي|اختي) (?:ضاع|ضاعت|مفقود|مفقودة|اختفى|اختفت)(?!\p{L})/u.test(part);
}

// Look for an outcome in the latest part of the turn. A later setback
// cancels relief. This also works while the reply model is still thinking.
function outcome(text: string): Reaction | undefined {
  const parts = text.split(/(?:[.!?؟;،,]|\b(?:but|however|except|yet)\b|\s(?:بس|لكن)\s)/u);
  for (const part of parts.reverse()) {
    if (immediateAlarm(part) || activeDanger(part)) return 'alarmed';
    if (/\bfound (?:him|her|them) (?:unconscious|unresponsive|bleeding|not breathing)\b/.test(part)) return 'alarmed';
    if (/\bfound (?:(?:him|her|them) dead|(?:his|her|their) bod(?:y|ies))\b/.test(part)) return 'sad';
    if (/\b(?:(?:nobody|no one) can find (?:him|her|them)|(?:hasn't|haven't) (?:come|made it) home|(?:they|my company) (?:just )?laid me off)\b/.test(part)) return 'concerned';
    if (/\b(?:(?:not|isn't|aren't) (?:safe|fine|okay|ok|better|well)|still (?:very )?(?:sick|hurting|in danger|in (?:the )?hospital)|back in (?:the )?hospital|got worse|(?:didn't|did not) (?:make a )?(?:full )?recover|no improvement)|(?:بعده|لسا|لسه|بعدها) (?:تعبان|مريض|بالمستشفى)|(?:مش|مو) (?:بخير|منيح)|ما (?:تحسن|تعافى)/u.test(part)) return 'concerned';
    if (/\b(?:safe (?:and sound|at home|back home)|(?:back )?home (?:and )?safe|found (?:him|her|them) safe|made a full recovery|fully recovered|out of (?:the )?(?:hospital|danger)|(?:is|are|'s|'re|'m|am) (?:finally )?(?:safe|okay|ok|fine|better) now|false alarm|what a relief|all clear)\b|(?:طلع|طلعت|طلعوا) من (?:ال)?مستشفى|(?:صار|طلع|صارت|طلعت) (?:بخير|منيح|تمام)|الحمد لله (?:على السلامة|سليم)|(?:لقيته|لقيتها|رجع|رجعت) (?:بخير|بالسلامة)/u.test(part)
      && !/\b(?:not|never|if|wish|hope|hasn't|isn't|wasn't|is he|is she|are they|is it|wonder whether|might be|may be)\b|(?:مش|مو|ما|اذا|يا ريت) /u.test(part)) return 'relieved';
    if (/\b(?:died|hospital|scared|sick|hurt|worried|accident|passed away|in danger)\b|المستشفى|تعبان|انسرقت|خايف|قلقان|توفي/u.test(part)) break;
  }
}

// Keep words local to the conversation. Only an enumerated cue leaves this module.
export function reactionFor(input: string): Reaction {
  const text = input.slice(-1800).toLowerCase().replace(/’/g, "'")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ');
  const result = outcome(text);
  if (result) return result;
  if (immediateAlarm(text)) return 'alarmed';
  if (/\bcan't breathe (?:from )?laughing\b/.test(text)) return 'amused';
  if (/\b(?:passed away|died|funeral|heartbroken|grieving|devastated|miss (?:him|her|them)|lost my (?:dog|cat|friend|mom|dad|wife|husband)|(?:feel|so|very|really|i'm|am) sad|in tears)\b|💔|😢|😭|توفي|وفاة|زعلان|حزين|الله يرحم/.test(text)) return 'sad';
  if (/\b(?:not (?:that |even |very )?(?:funny|a joke|kidding|joking)|no laughing|stop (?:smiling|laughing)|seriously|serious|no joke)\b|(?:مش|مو) (?:مضحك|مزح)|بجد|بلا مزح/.test(text)) return 'serious';
  if (/\b(?:bad news|terrified|panicking|frightened|hospital|accident|hurt|worried|anxious|scared|afraid|upset|terrible|struggling|angry|frustrated|lost my job|failed|rejected|laid off|did(?:n't| not) (?:win|get|pass)|not (?:so |very )?(?:good|happy|okay|ok|fine|great)|i'm sorry to hear)\b|😟|😡|خايف|قلقان|تعبان|مريض|خبر (?:سيء|سيئ|عاطل)|(?:مش|مو) (?:مبسوط|فرحان|منيح|كويس|بخير|حلو)|(?:ب?ال|عال)مستشفى|صار (?:معي |معنا )?حادث|خسرت شغلي|فقدت شغلي|انطردت من الشغل/.test(text)) return 'concerned';
  if (/\b(?:laughed at me|laughing at me|laughing nervously|laughed because i was nervous|trying not to cry|i got fired|they let me go from work)\b/.test(text)) return 'concerned';
  if (/\b(?:we (?:both |all )?cracked up|(?:everyone|the whole (?:room|place)|we (?:all|both)) (?:burst out laughing|lost it laughing|couldn't stop laughing)|i was in stitches|you crack me up)\b/.test(text)) return 'amused';
  if (/\b(?:ha(?:ha)+|lol|lmao|hilarious|cracked me up|very funny|so funny|that's funny|can't stop laughing|made me laugh|laughing so hard)\b|😂|🤣|ههه+|ضحكتني|بموت من الضحك/.test(text)) return 'amused';
  if (/\b(?:i (?:just )?(?:won|got the job|got promoted|passed|got engaged)|we (?:won|did it)|great news|good news|amazing|thrilled|so happy|fantastic|proud of you|congrats|celebrate)\b|🎉|🥳|نجحت|مبسوط|فرحان|خبر حلو|فزت/.test(text)) return 'excited';
  if (/\b(?:surprise[ds]?|shock(?:ed|ing)?|wow|no way|you won't believe|didn't expect|unexpected|guess what|unbelievable)\b|😮|😲|🤯|معقول|مش مصدق|يا الهي|مفاجاة/.test(text)) return 'surprised';
  if (/\b(?:just kidding|teasing|kidding around|gotcha|cheeky)\b|😉|😜|بمزح/.test(text)) return 'playful';
  if (/\b(?:thank you|i appreciate|love you|that's sweet|so kind|made my day|lovely)\b|❤️|🥰|شكرا|بحبك/.test(text)) return 'warm';
  if (/\b(?:i wonder|curious|tell me more|what happened next|how come|what was that like|interesting)\b|🤔|احكيلي اكتر|شو صار/.test(text)) return 'curious';
  if (/\b(?:too good to be true|sounds fishy|i doubt (?:it|that)|are you sure)\b|مش مقتنع|مو معقول هالحكي/.test(text)) return 'skeptical';
  if (/\b(?:making me blush|i'm blushing|so embarrassed)\b|خجلتني|كسفتني/.test(text)) return 'shy';
  const tone = inferVoiceEmotion(text);
  return tone === 'comforting' ? 'concerned' : tone;
}

function distress(cue: Reaction) {
  return cue === 'sad' || cue === 'concerned' || cue === 'serious' || cue === 'alarmed';
}

// Interpret short updates in the context of a recent scare. A hypothetical
// reunion or a question is not confirmation that someone is safe.
function callerCue(text: string, previous: Reaction): Reaction {
  const cue = reactionFor(text);
  if (previous !== 'concerned' || distress(cue) || cue === 'relieved') return cue;
  const words = text.slice(-500).toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim();
  if (/\b(?:no (?:sign|word|news)|still (?:looking|searching|waiting)|(?:isn't|aren't|not) back|(?:did|can) (?:they|you) find (?:him|her|them))\b/.test(words)) return 'concerned';
  if (/\b(?:(?:we|i|they)(?:'ve)? (?:finally |just )?found (?:him|her|them)|(?:he|she|they)(?:'s|'re| is| are) (?:finally )?back home)\b/.test(words)) {
    return /\?|\b(?:if|hope|wish|maybe|wonder|thought|dreamed|not|never|hasn't|haven't)\b/.test(words) ? 'concerned' : 'relieved';
  }
  return cue;
}

// A peak is a moment, not a pose to hold for every sentence.
const beats: Partial<Record<Reaction, [number, Reaction]>> = {
  amused: [1300, 'warm'], surprised: [950, 'curious'], shy: [1150, 'warm'],
  relieved: [1450, 'warm'], playful: [1450, 'warm'], skeptical: [1400, 'curious'],
};
function canShift(cue: Reaction) {
  return cue === 'neutral' || cue === 'warm' || cue === 'curious' || cue === 'concerned' || cue === 'sad' || cue === 'serious';
}

function followsUp(text: string) {
  const words = text.toLowerCase().replace(/[إأآ]/g,'ا').replace(/[.,!?،؟…]/g,' ').replace(/\s+/g,' ').trim();
  return /^(?:(?:yes|yeah|yep|right|okay|ok|exactly|i know|it is|i did|tell me more|go on|and then|ايه|اه|ايوه|صح|هيك|تمام|بالزبط|بالضبط|مزبوط|مظبوط|كمل|كملي|وبعدين|بعدين)(?: |$)){1,4}$/.test(words);
}

type Publisher = (cue: AvatarCue, signal: AbortSignal, pose: number) => Promise<void>;

export function createCallReactions(now = () => performance.now(), firstPose = 0) {
  let enabled = false;
  let listening: Reaction = 'neutral';
  let current: Reaction | 'attentive' = 'neutral';
  let ambiguous = false;
  let playing = false;
  let turn = 0;
  let requested: { turn: number; at: number; sentAt?: number } | undefined;
  let replyMs: number | undefined;
  let voiceMs: number | undefined;
  let lastEndedTurn = -1;
  let preparing = -1;
  let shifted = -1;
  let postureVersion = 0;
  // Redialing the same conversation should not replay every first pose.
  // Retain only a rotation index, never the last emotion or any dialogue.
  let usedPose = false;
  let lastLaugh = -Infinity;
  let interpreted: Reaction | undefined;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let transition: ReturnType<typeof setTimeout> | undefined;
  let forget: ReturnType<typeof setTimeout> | undefined;
  let previous: Reaction = 'neutral';
  let softened: Reaction | undefined;

  // Only a cue survives the end of playback. Never retain text across calls.
  function remember(cue: Reaction) {
    clearTimeout(forget);
    previous = beats[cue]?.[1] ?? (cue === 'excited' ? 'warm' : cue === 'alarmed' ? 'concerned' : cue);
    if (previous !== 'neutral') forget = setTimeout(() => { previous = 'neutral'; }, 24000);
  }
  function cancelBeat() {
    clearTimeout(transition);
    softened = undefined;
  }
  function clearTimers() {
    turn++;
    requested = replyMs = voiceMs = undefined;
    clearPreview();
    clearTimeout(settle);
    cancelBeat();
    remember('neutral');
  }
  let interim: ReturnType<typeof setTimeout> | undefined;
  let pendingPreview: Reaction | undefined;
  let publish: (() => void) | undefined;
  let detach: (() => void) | undefined;

  // The renderer needs its speaking direction before it creates the first
  // frames. Only the returning sound starts the expression release timers.
  function prepareSpeech() {
    if (playing || preparing === turn || requested?.turn !== turn || listening !== 'neutral' ||
        (current !== 'neutral' && current !== 'attentive')) return;
    preparing = turn;
    publish?.();
  }

  function canAttend() {
    // A friendly expression can linger briefly after an answer. Let new
    // speech take its place, but keep a reaction to the current sentence.
    return !playing && !distress(listening) && (current === 'neutral' || turn === lastEndedTurn);
  }

  function clearPreview() {
    clearTimeout(interim);
    pendingPreview = undefined;
  }
  function resetAfter(ms: number) {
    clearTimeout(settle);
    settle = setTimeout(() => {
      preparing = -1;
      cancelBeat();
      interpreted = undefined;
      current = listening = 'neutral';
      publish?.();
    }, ms);
  }
  function softenAfter(cue: Reaction, ms: number) {
    const beat = beats[cue];
    if (!beat) return;
    clearTimeout(transition);
    transition = setTimeout(() => {
      softened = cue;
      current = beat[1];
      publish?.();
    }, ms);
  }
  function show(cue: Reaction, fromReply = false) {
    const beat = beats[cue];
    // Playback can visit the same sentence again after synthesis. Don't
    // restart a laugh just because the next packet or sentence arrived.
    if (softened !== cue && current !== cue) {
      cancelBeat();
      current = cue;
      // Listening can start seconds ahead of synthesized speech. Don't
      // finish a smile before the first sound. Still bound the wait on a
      // slow or failed reply. Surprise while listening stays brief.
      const carry = fromReply || cue === 'amused' || cue === 'relieved' || cue === 'playful';
      if (beat) softenAfter(cue, !playing && carry ? 3200 : beat[0]);
    }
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
    if (distress(cue) && !(cue === 'concerned' && (listening === 'relieved' || ambiguous && interpreted))) return cue;
    return interpreted ?? (cue === 'neutral' ? listening : cue);
  }
  function tone(cue: Reaction): VoiceEmotion {
    if (cue === 'alarmed' || cue === 'sad' || cue === 'concerned') return 'comforting';
    if (cue === 'relieved' || cue === 'shy') return 'warm';
    if (cue === 'skeptical') return 'curious';
    return cue;
  }
  return {
    active: () => enabled,
    replyMs: () => replyMs,
    voiceMs: () => voiceMs,
    enable(value: boolean) {
      detach?.();
      if (value && usedPose) {
        firstPose = (firstPose + 1) % poseCount;
        usedPose = false;
      }
      enabled = value;
      lastLaugh = -Infinity;
      ambiguous = false;
      clearTimers();
      interpreted = undefined;
      current = listening = 'neutral';
      playing = false;
    },
    attach(send: Publisher) {
      detach?.();
      const controller = new AbortController();
      // Only advance on a real, accepted change. Retransmission, audio packets
      // and elapsed time alone must never trigger motion or extra requests.
      const nextPose = new Map<AvatarCue, number>();
      let last: AvatarCue | undefined = 'neutral';
      let lastVersion = postureVersion;
      let busy = false;
      // Rotate posture during ordinary conversation too. Keep it independent
      // from emotional interpretation, voice delivery and follow-up memory.
      const poseCue = (): AvatarCue => (playing || preparing === turn) &&
        (current === 'neutral' || current === 'attentive') ? 'conversational' : current;
      async function flush() {
        const sent = poseCue();
        const version = postureVersion;
        if (busy || controller.signal.aborted || (last === sent && lastVersion === version)) return;
        busy = true;
        try {
          const pose = nextPose.get(sent) ?? firstPose;
          await send(sent, controller.signal, pose);
          if (controller.signal.aborted) return;
          usedPose = true;
          nextPose.set(sent, (pose + 1) % poseCount);
          last = sent;
          lastVersion = version;
        } catch {
          // A failed update can leave only one of the two prompts applied.
          // Retry on the next change, never delay speech or reconnect the call.
          last = undefined;
        } finally {
          busy = false;
          if ((sent !== poseCue() || version !== postureVersion) && !controller.signal.aborted) void flush();
        }
      }
      publish = () => { void flush(); };
      publish();
      const stop = () => {
        controller.abort();
        if (detach !== stop) return;
        detach = publish = undefined;
        clearTimers();
        playing = false;
        interpreted = undefined;
        current = listening = 'neutral';
      };
      detach = stop;
      return stop;
    },
    attend() {
      if (pendingPreview === 'neutral') clearPreview();
      if (!enabled || current === 'attentive' || distress(listening) || pendingPreview) return;
      turn++;
      cancelBeat();
      playing = false;
      current = 'attentive';
      publish?.();
      resetAfter(12000);
    },
    preview(text: string, caller = true) {
      if (!enabled || !text.trim()) return;
      const cue = caller ? callerCue(text, previous) : reactionFor(text);
      if (!caller && cue === 'neutral' && /[\p{L}\p{N}]/u.test(text)) prepareSpeech();
      if (cue === pendingPreview) return;
      clearPreview();
      if (cue === 'neutral') {
        // Studio and Super Agent can have partial transcripts without any
        // voice activity events. A short stable stretch of ordinary speech
        // deserves attention, without overriding speech or a stronger cue.
        if (!caller || !canAttend() || !/[\p{L}\p{N}]/u.test(text)) return;
        pendingPreview = cue;
        interim = setTimeout(() => {
          pendingPreview = undefined;
          if (canAttend()) this.attend();
        }, 180);
        return;
      }
      pendingPreview = cue;
      // Ignore unstable single partials, e.g. a negation arriving a beat later.
      interim = setTimeout(() => {
        pendingPreview = undefined;
        if (caller) {
          turn++;
          playing = false;
          if (listening !== cue) cancelBeat();
          ambiguous = false;
          interpreted = undefined;
          listening = cue;
        }
        show(caller ? cue : respond(cue), !caller);
      }, caller && cue === 'alarmed' ? 80 : 220);
    },
    listen(text: string, typed = false) {
      if (!enabled) return;
      turn++;
      requested = { turn, at: now() };
      replyMs = voiceMs = undefined;
      // A hosted answer may still be draining after the next caller turn.
      // Its completion must not start the new reaction's release timers.
      playing = false;
      clearPreview();
      interpreted = undefined;
      const cue = callerCue(text, previous);
      const next = cue === 'neutral' && followsUp(text) ? previous : cue;
      // A follow-up can carry the same feeling across consecutive replies.
      // Vary the posture once without replaying an emotional peak.
      if (lastEndedTurn === turn - 1 && current === next && next !== 'neutral' && canShift(next)) postureVersion++;
      // Preserve a matching interim reaction's fade into the final transcript.
      if (next !== listening || current === 'excited') cancelBeat();
      listening = next;
      remember(next);
      // A place or past-tense feeling alone does not establish current distress.
      const withoutContext = text.replace(
        /\b(?:hospital|was (?:scared|worried|afraid|anxious)|used to be (?:afraid|scared))\b|(?:ب|عال)?المستشفى|كنت (?:قلقان|خايف)/giu, ''
      );
      ambiguous = listening === 'concerned' && withoutContext !== text && reactionFor(withoutContext) === 'neutral';
      if (typed && listening === 'neutral') {
        current = 'attentive';
        publish?.();
        resetAfter(12000);
      } else if (current !== 'attentive' || listening !== 'neutral') show(listening);
    },
    interpret(value: unknown) {
      // The chosen reply model can catch implicit meaning once it has the
      // entire turn. Keep clear distress ahead of a cheerful acknowledgement.
      if (!enabled || !isReaction(value)) return;
      if (distress(listening) && !ambiguous && (!distress(value) || listening === 'alarmed' || listening === 'sad')) return;
      if (listening === 'relieved' && (value === 'neutral' || value === 'warm')) return;
      if (listening === 'amused' && (value === 'neutral' || value === 'warm')) return;
      clearPreview();
      interpreted = listening = value;
      remember(value);
      show(value, true);
    },
    reply(text: string, present = true): VoiceEmotion | undefined {
      if (!enabled) return;
      const cue = respond(reactionFor(text));
      if (present) {
        clearPreview();
        if (cue === 'neutral') prepareSpeech();
        show(cue, true);
      }
      return tone(cue);
    },
    voiceBeat(emotion: VoiceEmotion | undefined, first: boolean) {
      if (!enabled || !emotion) return undefined;
      if (!first) return 'continuation' as const;
      if (emotion === 'amused') {
        if (Date.now() - lastLaugh < 18000) return 'continuation' as const;
        lastLaugh = Date.now();
      }
      return 'opening' as const;
    },
    interrupt() {
      if (!enabled) return;
      turn++;
      requested = replyMs = voiceMs = undefined;
      clearPreview();
      clearTimeout(settle);
      cancelBeat();
      playing = ambiguous = false;
      interpreted = undefined;
      current = listening = 'neutral';
      // A typed interruption delivers the next cue in this same event.
      // Skip the detour through neutral so it cannot delay urgent news.
      const send = publish;
      if (send) queueMicrotask(send);
    },
    phraseBreak() {
      // Pauses come from outgoing PCM. The renderer can already be on the
      // second phrase before we hear the first. Only act on this turn's PCM.
      const rendering = requested?.turn === turn && requested.sentAt !== undefined;
      if (!enabled || shifted === turn || (!playing && !rendering)) return;
      // The provider can already be animating the next clause while the
      // browser still waits for the laugh or exhale. Send the recovery
      // posture with that clause, without restarting the peak at playout.
      if (current !== 'attentive' && rendering && requested?.sentAt !== undefined) {
        const beat = beats[current];
        if (beat && now() - requested.sentAt >= beat[0]) {
          shifted = turn;
          clearTimeout(transition);
          softened = current;
          current = beat[1];
          publish?.();
          return;
        }
      }
      // A startled intake gives way to focused concern as the answer
      // develops. A late transcript of the same scare must not replay it.
      if (current === 'alarmed') {
        shifted = turn;
        softened = 'alarmed';
        current = 'concerned';
        publish?.();
        return;
      }
      if (current === 'attentive' ? preparing !== turn : !canShift(current)) return;
      shifted = turn;
      postureVersion++;
      publish?.();
    },
    whenHeard() {
      // Animation instructions go out early, but time their release against
      // the returning video call. A different turn invalidates a late onset.
      const expected = turn;
      if (requested?.turn === turn) requested.sentAt ??= now();
      prepareSpeech();
      if (!playing && current !== 'attentive' && beats[current]) clearTimeout(transition);
      return (detected = false) => {
        if (expected !== turn) return;
        // Never report a timer fallback or later sentence as the first sound.
        if (requested?.turn === turn) {
          if (detected) {
            replyMs = now() - requested.at;
            if (requested.sentAt !== undefined) voiceMs = requested.sentAt - requested.at;
          }
          requested = undefined;
        }
        this.playback(true);
      };
    },
    playback(active: boolean) {
      if (!enabled || (!active && !playing)) return;
      const onset = active && !playing;
      preparing = -1;
      playing = active;
      if (active) {
        // Start the release from the actual onset, once for the whole turn.
        if (current === 'attentive') show('neutral');
        else if (onset && current === 'neutral') publish?.();
        else if (onset) {
          const beat = beats[current];
          if (beat) softenAfter(current, beat[0]);
        }
        clearTimeout(settle);
        if (current === 'excited') clearTimeout(transition);
      }
      else {
        lastEndedTurn = turn;
        remember(listening);
        // Give concern more space than a playful expression. Avoid
        // carrying a startled look or a laugh into the next exchange.
        if (current === 'excited') {
          clearTimeout(transition);
          transition = setTimeout(() => {
            current = 'warm';
            publish?.();
          }, 650);
        }
        // A moment of shock gives way to continued concern, not an
        // immediate return to the relaxed expression of the reference photo.
        if (listening === 'alarmed') {
          listening = 'concerned';
          show('concerned');
        }
        resetAfter(distress(listening) ? 5000 : 1600);
      }
    },
  };
}
export type CallReactions = ReturnType<typeof createCallReactions>;
