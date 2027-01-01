// Observe the incoming performer track without connecting it to another
// speaker. The caller's mic and the outgoing synthesis never enter this tap.
export function returnedSpeech(context: AudioContext, performer: MediaStream, delayMs: () => number) {
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const samples = new Float32Array(2048);
  let waiting: ((detected: boolean) => void) | undefined;
  let reopen: (() => void) | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let quietFrames = 0;
  let sentAt = 0;
  let fastestReturnMs: number | undefined;
  let drainMs = 0;
  let needSilence = false;
  let closed = false;

  function release() {
    const resume = reopen;
    reopen = undefined;
    clearTimeout(deadline);
    resume?.();
  }
  function cancel() {
    clearInterval(interval);
    clearTimeout(timeout);
    clearTimeout(deadline);
    reopen = undefined;
    waiting = undefined;
  }
  function finish(detected = false) {
    const heard = waiting;
    release();
    cancel();
    heard?.(detected);
  }
  function sample() {
    if (!analyser || !waiting) return;
    try {
      analyser.getFloatTimeDomainData(samples);
      let power = 0;
      for (const value of samples) power += value * value;
      const quiet = power < samples.length * .003 ** 2;
      const elapsedMs = (context.currentTime - sentAt) * 1000;
      if (reopen) {
        // A replacement can be sent before the canceled audio has drained
        // from WebRTC. Inspect the return while the speaker is still muted.
        quietFrames = quiet ? quietFrames + 1 : 0;
        if (quietFrames >= 4 && (!drainMs || elapsedMs >= drainMs)) release();
        return;
      }
      if (quiet) needSilence = false;
      if (quiet || needSilence) return;
      if (Number.isFinite(elapsedMs) && elapsedMs > 0)
        fastestReturnMs = Math.min(fastestReturnMs ?? Infinity, elapsedMs);
      clearInterval(interval);
      clearTimeout(timeout);
      // The analyser sees the raw return, ahead of any manual speaker delay.
      const delay = delayMs();
      if (delay > 0) timeout = setTimeout(() => finish(true), delay);
      else finish(true);
    } catch { finish(); }
  }
  return {
    arm(heard: (detected: boolean) => void, resumeAfterCut?: () => void) {
      if (closed) return;
      cancel();
      waiting = heard;
      reopen = resumeAfterCut;
      sentAt = context.currentTime;
      // A decoder can output silence just after re-enabling its track,
      // before the canceled tail arrives. Use at most the first quarter
      // of the fastest measured render time in this call for draining.
      // This gate only runs after a cut, while the next reply is rendering.
      drainMs = Math.min(380, (fastestReturnMs ?? 0) / 4);
      quietFrames = 0;
      needSilence = false;
      if (context.state !== 'running') return finish();
      try {
        if (!source) {
          analyser = context.createAnalyser();
          analyser.fftSize = samples.length;
          source = context.createMediaStreamSource(performer);
          source.connect(analyser);
        }
        // Never hold an active speaker indefinitely on a noisy return.
        // This runs in parallel with rendering, before the next reply arrives.
        if (reopen) deadline = setTimeout(() => {
          // Let playback through even when the old noise never stops. It
          // cannot count as a new onset until we observe a fresh transition.
          needSilence = true;
          release();
        }, Math.max(240, drainMs + 120));
        interval = setInterval(sample, 20);
        // Real returns can take over two seconds, especially after a cut.
        timeout = setTimeout(finish, 2500 + delayMs());
      } catch { finish(); }
    },
    finish,
    cancel,
    close() {
      if (closed) return;
      closed = true;
      cancel();
      source?.disconnect();
    },
  };
}
