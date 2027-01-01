import { estimateDelay, type Sample } from './lipSync';
import { previewTiming } from './previewTiming';

export function checkResult(sound: Sample[], mouth: Sample[]) {
  const lag = estimateDelay(sound, mouth, true);
  if (lag === undefined) return 'Inconclusive. Try a longer reply.';
  if (Math.abs(lag) <= 40) return 'Roughly aligned (within 40 ms).';
  return (lag > 0 ? 'Voice leads' : 'Video leads') + ' by about ' + Math.abs(lag) + ' ms.';
}

// Compare the incoming performer with displayed frames on one local clock.
// This measures neither the user's mic nor output device latency. Keep only
// scalar levels and mouth openings for one short, explicitly requested check.
export async function checkLiveTiming(video: HTMLVideoElement, stream: MediaStream, context: AudioContext,
                                      signal: AbortSignal, valid: () => boolean) {
  const sound: Sample[] = [], mouth: Sample[] = [];
  const tracker = await previewTiming(video, (time, opening) => mouth.push([time, opening]), () => true, signal);
  if (!tracker) return 'Lip tracking unavailable.';
  let source: MediaStreamAudioSourceNode | undefined;
  try {
    signal.throwIfAborted();
    if (!valid() || context.state !== 'running') return 'Start again during a reply.';
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    const centerMs = data.length * 500 / context.sampleRate;
    tracker.start();
    const uninterrupted = await new Promise<boolean>(resolve => {
      const since = performance.now();
      let last = since;
      const stop = () => finish(false);
      function finish(ok: boolean) {
        clearInterval(timer);
        signal.removeEventListener('abort', stop);
        resolve(ok);
      }
      const timer = setInterval(() => {
        const now = performance.now();
        if (!valid() || context.state !== 'running' || now - last > 250) return finish(false);
        if (now - since >= 8000) return finish(true);
        last = now;
        analyser.getFloatTimeDomainData(data);
        let energy = 0;
        for (const value of data) energy += value * value;
        sound.push([now - centerMs, Math.sqrt(energy / data.length)]);
      }, 24);
      signal.addEventListener('abort', stop, { once: true });
    });
    return uninterrupted ? checkResult(sound, mouth) : 'Check interrupted. Try again.';
  } finally {
    source?.disconnect();
    tracker.close();
  }
}
