// Only a negative offset needs frame storage. Keep the original video
// decoding, so the call, recorder, audio path and face measurements stay live.
export const maxPictureDelay = 500;

export function delayPicture(video: HTMLVideoElement) {
  let ms = 0;
  let target = 0;
  let captured = -Infinity;
  let frame: number | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let last = -Infinity;
  let measured: number[] = [];
  // Match tracker samples to frames that actually reached the delayed canvas.
  // Only timestamps, enough for one eight-second check at up to 60 fps.
  const painted = new Map<number,number>();
  const queued = new Map<number, Window>();
  const pool: HTMLCanvasElement[] = [];

  function close() {
    if (frame !== undefined) video.cancelVideoFrameCallback(frame);
    frame = undefined;
    for (const [id, win] of queued) win.clearTimeout(id);
    queued.clear();
    pool.length = 0;
    canvas?.remove();
    canvas = undefined;
    last = -Infinity;
    measured = [];
    painted.clear();
    captured = -Infinity;
    target = ms = 0;
  }

  function capture(now: number, { expectedDisplayTime: at }: VideoFrameCallbackMetadata) {
    if (!canvas) return;
    frame = video.requestVideoFrameCallback(capture);
    // Bound the queue even if the page is throttled or the input is 60 fps.
    if (queued.size >= 18 || !video.videoWidth || !video.videoHeight) return;
    const win = video.ownerDocument.defaultView;
    if (!win) return;
    const scale = Math.min(1, 1024 / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    const copy = pool.pop() ?? video.ownerDocument.createElement('canvas');
    if (copy.width !== width) copy.width = width;
    if (copy.height !== height) copy.height = height;
    const context = copy.getContext('2d');
    const output = canvas.getContext('2d');
    if (!context || !output) return close();
    context.drawImage(video, 0, 0, width, height);
    function paint() {
      if (!canvas || at <= last) return;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      output!.drawImage(copy, 0, 0);
      canvas.hidden = false;
      last = at;
    }
    // Hold a still first frame during pre-roll rather than flashing live video.
    if (canvas.hidden) paint();
    // Stretch or shorten each frame interval by at most 12%. Keep all
    // frames already scheduled, including the last frame before a pause.
    const step = Math.min(8, Math.max(0, (at - captured) * .12));
    ms += Math.max(-step, Math.min(step, target - ms));
    captured = at;
    const start = win.performance.now() + at - now;
    const id = win.setTimeout(() => {
      queued.delete(id);
      if (at > last) {
        paint();
        const elapsed = win.performance.now() - start;
        measured.push(elapsed);
        painted.set(at, at + elapsed);
        if (painted.size > 512) painted.delete(painted.keys().next().value!);
        if (measured.length > 30) measured.shift();
      }
      pool.push(copy);
    }, Math.max(0, ms + at - now));
    queued.set(id, win);
  }

  return {
    applied: () => Math.round(ms),
    easeTo(value: number) {
      if (canvas && value > 0 && value <= maxPictureDelay) target = value;
    },
    paintedAt: (at: number) => painted.get(at),
    set(value: number) {
      if (ms === value && target === value) return;
      if (!value || value < 0 || value > maxPictureDelay) return close();
      if (typeof video.requestVideoFrameCallback !== 'function') return;
      target = ms = value;
      measured = [];
      painted.clear();
      if (canvas) {
        // Never show a buffered frame from the old setting after a change.
        for (const [id, win] of queued) win.clearTimeout(id);
        queued.clear();
        return;
      }
      canvas = video.ownerDocument.createElement('canvas');
      canvas.className = video.className;
      canvas.hidden = true;
      canvas.setAttribute('aria-hidden', 'true');
      canvas.setAttribute('data-delayed-picture', '');
      video.after(canvas);
      frame = video.requestVideoFrameCallback(capture);
    },
    flush() {
      painted.clear();
      for (const [id, win] of queued) win.clearTimeout(id);
      queued.clear();
    },
    report() {
      if (!measured.length) return 'Couldn’t measure video delay';
      const median = [...measured].sort((a,b) => a - b)[Math.floor(measured.length / 2)];
      return 'Video delay · ' + Math.round(median) + ' ms buffered';
    },
    close,
  };
}
