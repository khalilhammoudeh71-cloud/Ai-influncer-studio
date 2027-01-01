import { estimateDelay, type Sample } from './lipSync';
import { motionDelay } from './motionDelay';
import { previewTiming } from './previewTiming';
import { audioPresentationTime } from './previewAudio';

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

export function checkResult(sound: Sample[], mouth: Sample[], applied = 0, suggest?: (ms: number) => void) {
  // Measure around the known playback offset. A 500 ms manual hold can
  // otherwise move the correct match outside the tracker's search range.
  // Use the actual playback delay, including its sign, only once.
  const source = applied ? sound.map(([t, level]): Sample => [t - applied, level]) : sound;
  const target = estimateDelay(source, mouth, true) ?? motionDelay(source, mouth);
  if (target === undefined) {
    const speech = sound.filter(([, level]) => level > .004);
    if (!speech.length || speech[speech.length - 1][0] - speech[0][0] < 1100)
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
  return (now: number, level: number) => {
    if (level > .004) firstSpeech ??= now;
    return now - start >= 14000 || (firstSpeech !== undefined && now - firstSpeech >= 8000);
  };
}

// Compare the incoming performer with displayed frames on one local clock.
// This measures neither the user's mic nor output device latency. Keep only
// scalar levels and mouth openings for one short, explicitly requested check.
export async function checkLiveTiming(video: HTMLVideoElement, stream: MediaStream, context: AudioContext,
                                      signal: AbortSignal, valid: () => boolean,
                                      output?: AudioNode, paintedAt?: (at: number) => number | undefined,
                                      applied = 0, suggest?: (ms: number) => void) {
  const sound: Sample[] = [], mouth: Sample[] = [];
  const tracker = await previewTiming(video, (time, opening) => mouth.push([time, opening]), () => true, signal);
  if (!tracker) return 'Lip tracking unavailable.';
  let tap: ReturnType<typeof tapForCheck> | undefined;
  try {
    signal.throwIfAborted();
    if (!valid() || context.state !== 'running') return 'Start again during a reply.';
    tap = tapForCheck(context, stream, output);
    const { analyser } = tap;
    const data = new Float32Array(analyser.fftSize);
    const centerMs = data.length * 500 / context.sampleRate;
    tracker.start();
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
        analyser.getFloatTimeDomainData(data);
        let energy = 0;
        for (const value of data) energy += value * value;
        const at = output ? audioPresentationTime(context, context.currentTime) : now;
        const level = Math.sqrt(energy / data.length);
        sound.push([at - centerMs, level]);
        if (done(now, level)) finish(true);
      }, 24);
      signal.addEventListener('abort', stop, { once: true });
    });
    if (!uninterrupted) return 'Check interrupted. Try again.';
    if (!paintedAt) return checkResult(sound, mouth, applied, suggest);
    const shown: Sample[] = [];
    for (const [frame, opening] of mouth) {
      const at = paintedAt(frame);
      if (at !== undefined) shown.push([at, opening]);
    }
    return checkResult(sound, shown, applied, suggest);
  } finally {
    tap?.close();
    tracker.close();
  }
}
