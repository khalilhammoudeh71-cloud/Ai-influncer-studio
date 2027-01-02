// Optional local diagnostic for the fixed greeting. Keep only timing and
// relative aperture values, never the audio, images or landmark coordinates.
export class GreetingTiming {
  sound?: number;
  private baseline: number[] = [];
  private candidate?: number;
  private movement?: number;

  sample(time: number, aperture: number) {
    if (this.movement !== undefined || !Number.isFinite(aperture)) return;
    if (this.baseline.length < 3) {
      if (this.sound === undefined) this.baseline.push(aperture);
      return;
    }
    // Require a change of at least 5% of mouth width on two consecutive
    // frames. Ignore isolated landmark jitter and camera translation.
    const resting = [...this.baseline].sort((a, b) => a - b)[1];
    if (Math.abs(aperture - resting) < 0.05) this.candidate = undefined;
    else if (this.candidate === undefined || time - this.candidate > 150) this.candidate = time;
    else this.movement = this.candidate;
  }

  result() {
    if (this.sound === undefined || this.movement === undefined) return 'Mouth timing unavailable';
    const delta = this.movement - this.sound;
    const ms = Math.round(Math.abs(delta) / 10) * 10;
    return ms === 0 ? 'Mouth and sound started together (estimated)'
      : 'First mouth movement ~' + ms + ' ms ' + (delta < 0 ? 'before' : 'after') + ' sound';
  }
}

// A short opening syllable can last just two frames at 25–30 fps. Keep
// both throughout speech. Only throttle faster streams after the opening.
export function shouldSampleFrame(last: number, time: number, waiting: boolean) {
  return time > last && (waiting || time - last >= 30);
}

export async function previewTiming(
  video: HTMLVideoElement,
  onMouth?: (time: number, aperture: number, queuedMs?: number) => void,
  waiting?: () => boolean,
  signal?: AbortSignal,
  expression?: {watchExpression(): boolean; observeSmile(at: number, score: number): void},
  independentFrames = false,
) {
  if (typeof video.requestVideoFrameCallback !== 'function' ||
      typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined' || signal?.aborted) return;
  const worker = new Worker('/call-avatar/lip-tracker.js' + (expression ? '?expression=1' : independentFrames ? '?phrase=1' : ''));
  const timing = new GreetingTiming();
  let handle: number | undefined;
  let lastFrame = -Infinity;
  // Face detection can take longer than the first few video frames to warm
  // up. Wait for three fresh samples before the preview sends the greeting.
  let release!: () => void;
  const resting = new Promise<void>(resolve => { release = resolve; });
  let idleFrames = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  function finishWarmup() {
    clearTimeout(timeout);
    release();
  }
  let pending = false;
  let closed = false;
  let queuedMs: number | undefined;
  function close() {
    if (closed) return;
    closed = true;
    finishWarmup();
    if (handle !== undefined) video.cancelVideoFrameCallback(handle);
    worker.terminate();
    signal?.removeEventListener('abort', close);
  }
  const ready = await new Promise<boolean>(resolve => {
    const timeout = setTimeout(() => finish(false), 8000);
    const abort = () => finish(false);
    function finish(ok: boolean) {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      resolve(ok);
    }
    worker.onerror = abort;
    worker.onmessageerror = abort;
    worker.onmessage = e => finish(e.data.ready === true);
    signal?.addEventListener('abort', abort, { once: true });
  });
  if (!ready || signal?.aborted) { close(); return; }
  signal?.addEventListener('abort', close, { once: true });
  worker.onerror = close;
  worker.onmessageerror = close;
  worker.onmessage = ({ data: { time, aperture, smile } }) => {
    if (closed || time !== lastFrame) return;
    pending = false;
    if (performance.now() - time > 250) return;
    if (expression) {
      expression.observeSmile(time, smile);
      return;
    }
    if (!Number.isFinite(aperture)) return;
    timing.sample(time, aperture);
    if (++idleFrames === 3) finishWarmup();
    onMouth?.(time, aperture, queuedMs);
  };
  // Do not block paint or build up a backlog when the face model is slow.
  // The original display time travels with each frame through inference.
  const frame: VideoFrameRequestCallback = (_, { expectedDisplayTime: time, receiveTime }) => {
    if (closed) return;
    handle = video.requestVideoFrameCallback(frame);
    if (expression && (time - lastFrame < 190 || !expression.watchExpression())) return;
    if (pending || !shouldSampleFrame(lastFrame, time, !onMouth || !!waiting?.())) return;
    pending = true;
    lastFrame = time;
    queuedMs = receiveTime === undefined ? undefined : time - receiveTime;
    const scale = Math.min(1, 512 / Math.max(video.videoWidth, video.videoHeight));
    void createImageBitmap(video, {
      resizeWidth: Math.max(1, Math.round(video.videoWidth * scale)),
      resizeHeight: Math.max(1, Math.round(video.videoHeight * scale)),
    }).then(image => {
      if (closed) return image.close();
      try { worker.postMessage({ image, time }, [image]); }
      catch { image.close(); close(); }
    }, () => { pending = false; });
  };
  return {
    timing,
    resting,
    start() {
      if (closed || handle !== undefined) return;
      if (!expression) timeout = setTimeout(finishWarmup, 2200);
      handle = video.requestVideoFrameCallback(frame);
    },
    close,
  };
}
