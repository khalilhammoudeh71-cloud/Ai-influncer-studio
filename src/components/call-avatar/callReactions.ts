import { canGesture, isReaction, poseCount, type AvatarCue, type Reaction } from '../../../shared/avatarReaction';
import type { VoiceEmotion } from '../../../shared/voiceDelivery';

import { reactionFor } from '../../../shared/callReaction';
export { reactionFor } from '../../../shared/callReaction';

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

type Publisher = (cue: AvatarCue, signal: AbortSignal, pose: number, gesture: boolean) => Promise<void>;

export function createCallReactions(now = () => performance.now(), firstPose = 0) {
  let enabled = false;
  let listening: Reaction = 'neutral';
  let current: Reaction | 'attentive' = 'neutral';
  let ambiguous = false;
  let playing = false;
  let turn = 0;
  let replyId = 0;
  let requested: { turn: number; at: number; sentAt?: number } | undefined;
  let replyMs: number | undefined;
  let voiceMs: number | undefined;
  let lastEndedTurn = -1;
  // Watch the returned avatar only after a serious reply. Speech itself
  // raises the mouth corners. Never interpret that as an idle smile.
  let pauseAt = Infinity;
  let correctedTurn = -1;
  let smileSince: number | undefined;
  let lastSample = -Infinity;
  function watchExpression() {
    return enabled && !!publish && !playing && lastEndedTurn === turn &&
      correctedTurn !== turn && distress(listening) && current !== 'attentive' && distress(current);
  }
  let preparing = -1;
  let shift: { turn: number; at: number; final?: boolean } | undefined;
  let postureVersion = 0;
  let listeningBeat: { turn: number; since: number; words: number } | undefined;
  let portrait = false;
  let lastGesture = -Infinity;
  let accent: { turn: number; cue: AvatarCue; timer: ReturnType<typeof setTimeout> } | undefined;
  function endAccent() {
    clearTimeout(accent?.timer);
    accent = undefined;
  }
  function poseCue(): AvatarCue {
    return (playing || preparing === turn) && (current === 'neutral' || current === 'attentive')
      ? 'conversational' : current;
  }
  function emphasizing() {
    return accent?.turn === turn && poseCue() === accent.cue;
  }
  let gestureInterval = 18000;
  function emphasize() {
    const cue = poseCue();
    if (canGesture(cue) && now() - lastGesture >= gestureInterval) {
      endAccent();
      lastGesture = now();
      accent = { turn, cue, timer: setTimeout(() => {
        const restore = emphasizing();
        endAccent();
        if (restore) publish?.();
      }, 1400) };
    }
  }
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
    endAccent();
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
      if (accent && !emphasizing()) endAccent();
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
    watchExpression,
    observeSmile(at: number, score: number) {
      if (!watchExpression() || !Number.isFinite(at) || at < pauseAt || at <= lastSample) return;
      if (at - lastSample > 450) smileSince = undefined;
      lastSample = at;
      if (!Number.isFinite(score) || score < .55) {
        smileSince = undefined;
        return;
      }
      smileSince ??= at;
      if (at - smileSince < 380) return;
      // One fresh posture per turn. Any newer turn takes precedence, even
      // when the previous provider request is still in flight.
      correctedTurn = turn;
      postureVersion++;
      publish?.();
      resetAfter(10000);
    },
    replyId: () => replyId,
    replyMs: () => replyMs,
    voiceMs: () => voiceMs,
    enable(value: boolean) {
      detach?.();
      if (value && usedPose) {
        firstPose = (firstPose + 1) % poseCount;
        usedPose = false;
      }
      enabled = value;
      lastGesture = lastLaugh = -Infinity;
      ambiguous = false;
      clearTimers();
      interpreted = undefined;
      current = listening = 'neutral';
      playing = false;
    },
    attach(send: Publisher, closeUp = false) {
      // Close portraits use shoulders and posture only. Keep larger
      // waist-up gestures farther apart across replies.
      gestureInterval = closeUp ? 12000 : 18000;
      portrait = closeUp;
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
      let lastGestureSent = false;
      let lastAccentPose: number | undefined;
      let lastPose = firstPose;
      async function flush() {
        const sent = poseCue();
        const version = postureVersion;
        const gesture = emphasizing();
        const samePose = last === sent && lastVersion === version;
        if (busy || controller.signal.aborted || (samePose && gesture === lastGestureSent)) return;
        busy = true;
        try {
          // Dropping the brief gesture restores the same speaking pose.
          // It must not rotate the whole body again.
          // The same shoulder accent can accompany several different moods.
          // Vary the physical movement across moods, even on the first time
          // each one occurs. Count only gestures accepted by the renderer.
          let pose = samePose ? lastPose : (nextPose.get(sent) ?? firstPose);
          if (gesture && pose === lastAccentPose) pose = (pose + 1) % poseCount;
          await send(sent, controller.signal, pose, gesture);
          if (controller.signal.aborted) return;
          usedPose = true;
          if (gesture) lastAccentPose = pose;
          if (!samePose || gesture) nextPose.set(sent, (pose + 1) % poseCount);
          lastPose = pose;
          lastGestureSent = gesture;
          last = sent;
          lastVersion = version;
        } catch {
          // A failed update can leave only one of the two prompts applied.
          // Retry on the next change, never delay speech or reconnect the call.
          last = undefined;
        } finally {
          busy = false;
          if ((sent !== poseCue() || version !== postureVersion || gesture !== emphasizing()) && !controller.signal.aborted) void flush();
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
    attend(words = 0) {
      if (pendingPreview === 'neutral') clearPreview();
      if (!enabled || current === 'attentive' || distress(listening) || pendingPreview) return;
      turn++;
      cancelBeat();
      playing = false;
      current = 'attentive';
      listeningBeat = { turn, since: now(), words };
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
        if (!caller) return;
        const count = text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
        // A longer story deserves an acknowledgement while it is still
        // being told. Count new words only, never retain the caller's text.
        if (current === 'attentive' && listeningBeat?.turn === turn &&
            !playing && preparing !== turn && !distress(listening)) {
          if (now() - listeningBeat.since >= 2200 && count >= 7 && count > listeningBeat.words) {
            listeningBeat = undefined;
            postureVersion++;
            publish?.();
            resetAfter(12000);
          } else listeningBeat.words = Math.max(listeningBeat.words, count);
          return;
        }
        // Studio and Super Agent can have partial transcripts without any
        // voice activity events. A short stable stretch of ordinary speech
        // deserves attention, without overriding speech or a stronger cue.
        if (!canAttend() || !count) return;
        pendingPreview = cue;
        interim = setTimeout(() => {
          pendingPreview = undefined;
          if (canAttend()) this.attend(count);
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
      replyId++;
      requested = { turn, at: now() };
      replyMs = voiceMs = undefined;
      endAccent();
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
      endAccent();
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
    openingEmphasis() {
      // An early accent must not pull a hand into a tight portrait, rush
      // through an emotional peak or steal focus from a serious response.
      if (!portrait || !canGesture(poseCue()) || now() - lastGesture < gestureInterval) return;
      this.sustainedSpeech();
    },
    sustainedSpeech() {
      // A connected sentence can lack a distinct accent. Give it a single
      // shift, without scheduling another one for each packet or phrase.
      if (shift?.turn === turn || distress(listening)) return;
      this.phraseBreak();
    },
    phraseBreak() {
      // Pauses come from outgoing PCM. The renderer can already be on the
      // second phrase before we hear the first. Only act on this turn's PCM.
      const rendering = requested?.turn === turn && requested.sentAt !== undefined;
      if (!enabled || (!playing && !rendering)) return;
      if (shift?.turn === turn) {
        // A longer answer can turn on a second point. Follow an actual
        // speech beat only, well after the first, without looping the poses
        // or replaying laughter, surprise or grief.
        if (!playing || !canGesture(poseCue()) || shift.final || now() - shift.at < 6500) return;
        endAccent();
        shift.final = true;
        postureVersion++;
        publish?.();
        return;
      }
      // The provider can already be animating the next clause while the
      // browser still waits for the laugh or exhale. Send the recovery
      // posture with that clause, without restarting the peak at playout.
      if (current !== 'attentive' && rendering && requested?.sentAt !== undefined) {
        const beat = beats[current];
        if (beat && now() - requested.sentAt >= beat[0]) {
          shift = { turn, at: now() };
          clearTimeout(transition);
          softened = current;
          current = beat[1];
          // Match the new clause with a brief movement on the softened
          // expression. Restoring it must not replay the emotional peak.
          emphasize();
          publish?.();
          return;
        }
      }
      // A startled intake gives way to focused concern as the answer
      // develops. A late transcript of the same scare must not replay it.
      if (current === 'alarmed') {
        shift = { turn, at: now() };
        softened = 'alarmed';
        current = 'concerned';
        publish?.();
        return;
      }
      if (current === 'attentive' ? preparing !== turn : !canShift(current)) return;
      shift = { turn, at: now() };
      postureVersion++;
      emphasize();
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
        if (accent) {
          endAccent();
          publish?.();
        }
        lastEndedTurn = turn;
        pauseAt = now();
        smileSince = undefined;
        lastSample = -Infinity;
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
