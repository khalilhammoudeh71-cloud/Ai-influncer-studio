import { estimateDelay, type Sample } from './lipSync';
import { motionDelay, speechAgreement } from './motionDelay';
import { previewTiming } from './previewTiming';
import { audioPresentationTime } from './previewAudio';
import { packetEnergy, summarizePlayback, type PlaybackReport } from './playbackProbe';

// Fixed mode already has an output after the delay and interruption gate.
// Tap that output without touching its connection to the speakers.
export function tapForCheck(context: AudioContext, stream: MediaStream, output?: AudioNode) {
  const source = output ?? context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  return { analyser, close() {
    try { source.disconnect(analyser); } catch { /* Interrupted or already disconnected. */ }
  } };
}

// Keep only one scalar estimate per session. Re-checking the same utterance
// cannot corroborate a reversal or a large jump. Any disagreement requires
// another sample, even if the newest estimate alone would be a small change.
export function timingConsensus() {
  let last: { reply: number; applied: number; target: number } | undefined;
  return (reply: number, applied: number, target?: number) => {
    const prior = last;
    last = undefined;
    if (target === undefined || Math.abs(target - applied) <= 40) return;
    if (prior && prior.applied === applied) {
      if (prior.reply !== reply && Math.abs(prior.target - target) <= 40 &&
          Math.sign(prior.target) === Math.sign(target)) {
        return Math.round((prior.target + target) / 10) * 5;
      }
    } else if (Math.abs(target - applied) <= 100 && target * applied >= 0) return target;
    last = { reply, applied, target };
  };
}

function hasSpeechSpan(sound: Sample[]) {
  const speech = sound.filter(([, level]) => level > .004);
  return speech.length > 0 && speech[speech.length - 1][0] - speech[0][0] >= 1100;
}

export function checkResult(sound: Sample[], mouth: Sample[], applied = 0, suggest?: (ms: number) => void) {
  // Measure around the known playback offset. A 500 ms manual hold can
  // otherwise move the correct match outside the tracker's search range.
  // Use the actual playback delay, including its sign, only once.
  const source = applied ? sound.map(([t, level]): Sample => [t - applied, level]) : sound;
  const levelMatch = estimateDelay(source, mouth, true) ?? speechAgreement(source, mouth);
  const motionMatch = motionDelay(source, mouth);
  if (levelMatch !== undefined && motionMatch !== undefined && Math.abs(levelMatch - motionMatch) > 70)
    return 'Inconclusive. Speech and mouth movements gave conflicting timings.';
  const target = levelMatch ?? motionMatch;
  if (target === undefined) {
    if (!hasSpeechSpan(sound))
      return 'Inconclusive. Too little speech. Try a longer reply.';
    const openings = mouth.map(([, opening]) => opening);
    if (mouth.length < 25 || Math.max(...openings) - Math.min(...openings) < .02)
      return 'Inconclusive. Couldn’t track enough lip movement. Try a clearer view of the mouth.';
    return 'Inconclusive. Speech and mouth movements didn’t match consistently.';
  }
  const lag = target - applied;
  if (Math.abs(lag) <= 40) return 'Roughly aligned (within 40 ms).';
  suggest?.(target);
  return (lag > 0 ? 'Voice leads' : 'Video leads') + ' by about ' + Math.abs(lag) + ' ms.';
}

// Allow up to six extra seconds for the renderer to start speaking. An
// idle check still finishes, even if the avatar never replies.
export function timingWindow(start: number) {
  let firstSpeech: number | undefined;
  return (now: number, level: number, changedAt = -Infinity) => {
    // trackedResult discards samples before the latest correction. Its
    // eight-second window must start with speech at that setting too.
    // Keep the original deadline even if the tracker adjusts repeatedly.
    if (firstSpeech !== undefined && changedAt > firstSpeech) firstSpeech = undefined;
    if (level > .004 && now >= changedAt) firstSpeech ??= now;
    return now - start >= 14000 || (firstSpeech !== undefined && now - firstSpeech >= 8000);
  };
}

type TrackingCheck = {
  subscribe: (sample: (time: number, opening: number) => void) => () => void;
  offset: () => number;
  changedAt: () => number;
};

// Measure the actual post-delay output during the most recent stable part
// of this check. Earlier settings and unpainted canvas frames cannot vote.
// This is read-only. Never feed a measured residual back into Track lips.
export function trackedResult(sound: Sample[], mouth: Sample[], offset: number, changedAt: number,
                              paintedAt: (at: number) => number | undefined) {
  const latest = sound.filter(([time]) => time >= changedAt);
  if (!hasSpeechSpan(latest) && hasSpeechSpan(sound))
    return 'Inconclusive. Timing changed too late to check the new setting. Try another reply.';
  const shown: Sample[] = [];
  for (const [frame, opening] of mouth) {
    if (frame < changedAt) continue;
    const at = offset < 0 ? paintedAt(frame) : frame;
    if (at !== undefined) shown.push([at, opening]);
  }
  return checkResult(latest, shown, offset);
}

// Compare the incoming performer with displayed frames on one local clock.
// This measures neither the user's mic nor output device latency. Keep only
// scalar levels and mouth openings for one short, explicitly requested check.
export async function checkLiveTiming(video: HTMLVideoElement, stream: MediaStream, context: AudioContext,
                                      signal: AbortSignal, valid: () => boolean,
                                      output?: AudioNode, paintedAt?: (at: number) => number | undefined,
                                      applied = 0, suggest?: (ms: number, reply?: number) => void,
                                      currentReply?: () => number, tracking?: TrackingCheck,
                                      diagnostic?: { input?: AudioNode; report: (data: PlaybackReport) => void }) {
  const sound: Sample[] = [], mouth: Sample[] = [];
  let sampledReply: number | undefined;
  const sample = (time: number, opening: number) => { mouth.push([time, opening]); };
  // Adaptive playback already has a face tracker. A second worker can
  // compete for frames and change the timing we're trying to measure.
  const tracker = tracking ? undefined : await previewTiming(video, sample, () => true, signal);
  if (!tracker && !tracking) return 'Lip tracking unavailable.';
  let unsubscribe: (() => void) | undefined;
  let tap: ReturnType<typeof tapForCheck> | undefined;
  let before: ReturnType<typeof tapForCheck> | undefined;
  const incoming: Sample[] = [], raw: number[] = [], rendered: number[] = [], queue: number[] = [];
  try {
    signal.throwIfAborted();
    if (!valid() || context.state !== 'running') return 'Start again during a reply.';
    tap = tapForCheck(context, stream, output);
    if (output && diagnostic?.input) before = tapForCheck(context, stream, diagnostic.input);
    const original = before && new Float32Array(before.analyser.fftSize);
    let epoch = context.currentTime, stableAt = tracking?.changedAt() ?? -Infinity;
    const { analyser } = tap;
    const data = new Float32Array(analyser.fftSize);
    const centerMs = data.length * 500 / context.sampleRate;
    unsubscribe = tracking?.subscribe(sample);
    tracker?.start();
    const uninterrupted = await new Promise<boolean>(resolve => {
      let last = performance.now();
      const done = timingWindow(last);
      const stop = () => finish(false);
      function finish(ok: boolean) {
        clearInterval(timer);
        signal.removeEventListener('abort', stop);
        resolve(ok);
      }
      const timer = setInterval(() => {
        const now = performance.now();
        if (!valid() || context.state !== 'running' || now - last > 250) return finish(false);
        last = now;
        const clock = context.currentTime;
        if (before && original) before.analyser.getFloatTimeDomainData(original);
        analyser.getFloatTimeDomainData(data);
        let energy = 0;
        for (const value of data) energy += value * value;
        const at = output ? audioPresentationTime(context, clock) : now;
        const level = Math.sqrt(energy / data.length);
        // The check may be armed before speech begins. Stop at the next
        // reply boundary so two different replies cannot confirm each other.
        if (currentReply) {
          const reply = currentReply();
          if (sampledReply !== undefined && reply !== sampledReply) return finish(true);
          if (level > .004) sampledReply ??= reply;
        }
        if (original) {
          // Use the same presentation clock for both paths. Queue latency is
          // shown for context only and never added to either result again.
          const changed = tracking?.changedAt() ?? -Infinity;
          if (changed !== stableAt) {
            incoming.length = raw.length = rendered.length = queue.length = 0;
            stableAt = changed;
            epoch = clock;
          }
          const end = Math.round((clock - epoch) * context.sampleRate);
          packetEnergy(raw, original, context.sampleRate, end);
          packetEnergy(rendered, data, context.sampleRate, end);
          let sum = 0;
          for (const value of original) sum += value * value;
          incoming.push([at - centerMs, Math.sqrt(sum / original.length)]);
          const stamp = context.getOutputTimestamp?.();
          if (stamp?.performanceTime && stamp.contextTime != null && at >= now && at-now < 1000)
            queue.push(at-now);
        }
        sound.push([at - centerMs, level]);
        if (done(now, level, tracking?.changedAt())) finish(true);
      }, 24);
      signal.addEventListener('abort', stop, { once: true });
    });
    if (!uninterrupted) return 'Check interrupted. Try again.';
    if (diagnostic && !signal.aborted && valid()) {
      const offset = tracking?.offset() ?? applied;
      const stable = mouth.filter(([time]) => time >= stableAt);
      diagnostic.report({
        ...summarizePlayback(raw, rendered, stable, queue, offset < 0 ? paintedAt : undefined),
        incoming: checkResult(before ? incoming : sound, stable),
        native: !output,
        applied: offset,
      });
    }
    if (tracking && paintedAt)
      return trackedResult(sound, mouth, tracking.offset(), tracking.changedAt(), paintedAt);
    const record = (ms: number) => suggest?.(ms, sampledReply);
    if (!paintedAt) return checkResult(sound, mouth, applied, record);
    const shown: Sample[] = [];
    for (const [frame, opening] of mouth) {
      const at = paintedAt(frame);
      if (at !== undefined) shown.push([at, opening]);
    }
    return checkResult(sound, shown, applied, record);
  } finally {
    before?.close();
    tap?.close();
    unsubscribe?.();
    tracker?.close();
  }
}
