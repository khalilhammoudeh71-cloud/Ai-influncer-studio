import { delayReport, observeAudio } from './previewAudio';
import { readDelay, watchDelay } from './voiceDelaySetting';
import { onVideoAdvancing } from './videoReady';

// Only the short, generated preview is buffered. Never invoked by a call.
// Keep the original tracks together, before any speaker delay is added.
export function bufferGreeting(stream: MediaStream) {
  if (typeof MediaRecorder === 'undefined') return;
  try {
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const clip = new Promise<Blob | undefined>(resolve => {
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => resolve(undefined);
      recorder.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: chunks[0].type }) : undefined);
    });
    recorder.start();
    const stop = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
    return {
      stop,
      async finish() {
        stop();
        return Promise.race([clip, new Promise<undefined>(resolve => setTimeout(resolve, 1500))]);
      },
    };
  } catch {
    // A browser without a compatible encoder can still play the live preview.
    return undefined;
  }
}

export async function replayGreeting(clip: Blob, video: HTMLVideoElement, signal: AbortSignal) {
  signal.throwIfAborted();
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const url = URL.createObjectURL(clip);
  let stopWatching: (() => void) | undefined;
  let stopFrames: (() => void) | undefined;
  let observer: ReturnType<typeof observeAudio> | undefined;
  let interval: number | undefined;
  let tail: number | undefined;
  let timer: number | undefined;
  const cleanup = new AbortController();
  try {
    const input = ctx.createMediaElementSource(video);
    const output = ctx.createDelay(1);
    const initial = readDelay();
    let changed = false, heard = false, moving = false;
    output.delayTime.value = initial / 1000;
    input.connect(output).connect(ctx.destination);
    observer = observeAudio(input, output);
    stopWatching = watchDelay(() => {
      const ms = readDelay();
      if (ms !== initial) changed = true;
      output.delayTime.value = ms / 1000;
    });
    const finished = new Promise<void>((resolve, reject) => {
      const opts = { once: true, signal: cleanup.signal };
      signal.addEventListener('abort', () => reject(signal.reason), opts);
      video.addEventListener('error', () => reject(Error('Replay unavailable')), opts);
      video.addEventListener('ended', () => {
        tail = window.setTimeout(resolve, readDelay() + 80);
      }, opts);
      timer = window.setTimeout(() => reject(Error('Replay timed out')), 30000);
    });
    interval = window.setInterval(() => {
      if (observer?.sample() !== undefined) heard = true;
    }, 16);
    video.src = url;
    stopFrames = onVideoAdvancing(video, () => { moving = true; });
    await Promise.all([ctx.resume(), video.play(), finished]);
    if (!heard || !moving) throw Error('Missing replay sound or video');
    return changed ? 'Timing changed · Replay to measure' : delayReport(observer.measured(), initial);
  } finally {
    window.clearTimeout(timer);
    window.clearTimeout(tail);
    window.clearInterval(interval);
    cleanup.abort();
    stopWatching?.();
    stopFrames?.();
    observer?.close();
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
    void ctx.close();
  }
}
