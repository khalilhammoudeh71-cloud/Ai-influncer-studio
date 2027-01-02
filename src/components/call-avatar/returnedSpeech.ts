// Observe the incoming performer track without connecting it to another
// speaker. The caller's mic and the outgoing synthesis never enter this tap.
export function returnedSpeech(context: AudioContext, performer: MediaStream, delayMs: () => number,
                               output?: () => AudioNode | undefined) {
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let speaker: { node: AudioNode; meter: AnalyserNode } | undefined;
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
  let heardReturn = false;
  let quietSince: number | undefined;
  let lastSample: number | undefined;

  function release() {
    const resume = reopen;
    reopen = undefined;
    clearTimeout(deadline);
    resume?.();
  }
  function cancel() {
    heardReturn = false;
    quietSince = lastSample = undefined;
    clearInterval(interval);
    clearTimeout(timeout);
    clearTimeout(deadline);
    if (speaker) {
      try { speaker.node.disconnect(speaker.meter); } catch { /* Output already switched. */ }
      speaker = undefined;
    }
    reopen = undefined;
    waiting = undefined;
  }
  function finish(detected = false) {
    const heard = waiting;
    release();
    cancel();
    heardReturn = detected && !!heard;
    heard?.(detected);
  }
  function isQuiet(meter: AnalyserNode) {
    meter.getFloatTimeDomainData(samples);
    let power = 0;
    for (const value of samples) power += value * value;
    return power < samples.length * .003 ** 2;
  }
  // Only polled for a late completion. A missing, muted or stalled track
  // also returns zeros. None of those can establish that speech ended.
  function playbackTail(advancing: boolean) {
    const track = performer.getAudioTracks()[0];
    if (!heardReturn || !analyser || !advancing || context.state !== 'running' ||
        track?.readyState !== 'live' || !track.enabled || track.muted) {
      quietSince = lastSample = undefined;
      return;
    }
    try {
      const now = context.currentTime;
      if (!Number.isFinite(now) || (lastSample !== undefined && now <= lastSample)) {
        quietSince = lastSample = undefined;
        return;
      }
      if (lastSample === undefined || now - lastSample > .25) quietSince = undefined;
      lastSample = now;
      if (isQuiet(analyser)) quietSince ??= now;
      else quietSince = undefined;
      // The performer tap is upstream of any user-selected audio delay.
      return quietSince !== undefined && (now - quietSince) * 1000 >= 1200 + Math.max(0, delayMs())
        ? 'drained' : 'pending';
    } catch {
      quietSince = lastSample = undefined;
      return;
    }
  }
  function sample() {
    if (!analyser || !waiting) return;
    try {
      if (speaker && output?.() !== speaker.node) return finish();
      const quiet = isQuiet(speaker?.meter ?? analyser);
      if (speaker) {
        if (!quiet) finish(true);
        return;
      }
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
      // Track lips can shorten its opening hold from 1500 ms to a few
      // frames. Follow the actual output instead of scheduling expression
      // changes against a temporary delay. Never route it back to the mic.
      const node = output?.();
      const delay = delayMs();
      if (node && delay > 0) {
        const meter = context.createAnalyser();
        meter.fftSize = samples.length;
        node.connect(meter);
        speaker = { node, meter };
        clearTimeout(timeout);
        timeout = setTimeout(finish, delay + 250);
        return;
      }
      clearInterval(interval);
      clearTimeout(timeout);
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
    playbackTail,
    cancel,
    close() {
      if (closed) return;
      closed = true;
      cancel();
      source?.disconnect();
    },
  };
}
