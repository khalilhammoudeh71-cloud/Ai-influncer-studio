import { delayReport, observeAudio } from './previewAudio';
import { followPhrases } from './phrasePlayback';
import { delayPicture } from './pictureDelay';
import { readAutoSync, playbackDelay, readPictureDelay, readSyncMode, watchDelay } from './voiceDelaySetting';
import { onVideoAdvancing } from './videoReady';
import { speechDelay } from './voiceDelay';
import { LipSyncCheck } from './lipSync';
import { previewTiming } from './previewTiming';

export { bufferGreeting } from './performerClip';

// The recorder sees the raw tracks before the speaker delay. Keep the
// estimate with this clip only, and always respect a manual override.
export type Greeting = { clip: Blob; estimatedDelay?: number };

export function replayDelay(manual: number, automatic: boolean, estimated?: number) {
  if (automatic && estimated !== undefined && estimated < 0) return estimated;
  return automatic && estimated !== undefined ? Math.max(manual, estimated) : manual;
}

export async function replayGreeting(
  { clip, estimatedDelay }: Greeting, video: HTMLVideoElement, signal: AbortSignal,
  checkSync = false, onDelay?: (delay: number) => void,
) {
  signal.throwIfAborted();
  let ctx: AudioContext | undefined;
  let output: ReturnType<typeof speechDelay> | undefined;
  const url = URL.createObjectURL(clip);
  let stopWatching: (() => void) | undefined;
  let stopFrames: (() => void) | undefined;
  let observer: ReturnType<typeof observeAudio> | undefined;
  let interval: number | undefined;
  let tail: number | undefined;
  let timer: number | undefined;
  let phrases: ReturnType<typeof followPhrases> | undefined;
  let input: MediaElementAudioSourceNode | undefined;
  const sync = checkSync && readSyncMode() !== 'phrase' ? new LipSyncCheck() : undefined;
  let probe: Awaited<ReturnType<typeof previewTiming>>;
  const cleanup = new AbortController();
  const picture = delayPicture(video);
  try {
    if (sync) {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      void ctx.resume().catch(() => {});
      probe = await previewTiming(video, sync.opening, undefined, signal).catch(() => undefined);
      signal.throwIfAborted();
    }
    const original = readSyncMode() === 'original';
    const offset = replayDelay(playbackDelay(), readAutoSync(), estimatedDelay);
    const initial = Math.max(0, offset);
    const videoDelay = Math.max(readPictureDelay(), -offset);
    if (readAutoSync()) onDelay?.(offset);
    let changed = false, heard = false, moving = false;
    // A regular replay is just one video file. Create Web Audio only if
    // the user explicitly measures or adjusts playback. Once connected a
    // media element must keep that path until it is remounted.
    function route(ms: number) {
      if (!output) {
        if (!sync && readSyncMode() === 'original') return;
        ctx ??= new AudioContext({ latencyHint: 'interactive' });
        input = ctx.createMediaElementSource(video);
        output = speechDelay(ctx, ms);
        input.connect(output.input);
        output.output.connect(ctx.destination);
        observer = observeAudio(input, output.output, sync?.level);
        interval = window.setInterval(() => {
          if (observer?.sample() !== undefined) heard = true;
        }, 16);
      }
      output.set(ms);
    }
    function track() {
      phrases?.close();
      phrases = undefined;
      if (readSyncMode() !== 'phrase') return;
      onDelay?.(-picture.applied());
      phrases = followPhrases(video, picture, () => input && output ? {input, output: output.output} : undefined,
        { onDelay, check: checkSync && !changed });
    }
    route(initial);
    stopWatching = watchDelay(() => {
      changed = true;
      probe?.close();
      picture.set(readPictureDelay());
      route(playbackDelay());
      track();
      void ctx?.resume().catch(() => {});
    });
    const finished = new Promise<void>((resolve, reject) => {
      const opts = { once: true, signal: cleanup.signal };
      signal.addEventListener('abort', () => reject(signal.reason), opts);
      video.addEventListener('error', () => reject(Error('Replay unavailable')), opts);
      video.addEventListener('ended', () => {
        tail = window.setTimeout(resolve, Math.max(output?.applied() ?? 0, picture.applied()) + 80);
      }, opts);
      timer = window.setTimeout(() => reject(Error('Replay timed out')), 90000);
    });
    video.src = url;
    picture.set(videoDelay);
    track();
    probe?.start();
    stopFrames = onVideoAdvancing(video, () => { moving = true; });
    await Promise.all([ctx?.resume(), video.play(), finished]);
    if ((!changed && observer && !heard) || !moving) throw Error('Missing replay sound or video');
    const report = changed ? 'Timing changed · Replay to measure'
      : original ? 'Original timing'
      : phrases ? phrases.report()
      : videoDelay ? picture.report() : delayReport(observer?.measured(), initial);
    return { report, sync: !changed ? phrases?.result() ?? sync?.result() : undefined };
  } finally {
    window.clearTimeout(timer);
    window.clearTimeout(tail);
    window.clearInterval(interval);
    cleanup.abort();
    stopWatching?.();
    stopFrames?.();
    probe?.close();
    phrases?.close();
    observer?.close();
    output?.disconnect();
    picture.close();
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
    void ctx?.close();
  }
}
