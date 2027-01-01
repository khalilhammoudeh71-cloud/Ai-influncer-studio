// Observe the incoming performer track without connecting it to another
// speaker. The caller's mic and the outgoing synthesis never enter this tap.
export function returnedSpeech(context: AudioContext, performer: MediaStream, delayMs: () => number) {
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const samples = new Float32Array(2048);
  let waiting: ((detected: boolean) => void) | undefined;
  let closed = false;

  function cancel() {
    clearInterval(interval);
    clearTimeout(timeout);
    waiting = undefined;
  }
  function finish(detected = false) {
    const heard = waiting;
    cancel();
    heard?.(detected);
  }
  function sample() {
    if (!analyser || !waiting) return;
    try {
      analyser.getFloatTimeDomainData(samples);
      let power = 0;
      for (const value of samples) power += value * value;
      if (power < samples.length * .003 ** 2) return;
      clearInterval(interval);
      clearTimeout(timeout);
      // The analyser sees the raw return, ahead of any manual speaker delay.
      const delay = delayMs();
      if (delay > 0) timeout = setTimeout(() => finish(true), delay);
      else finish(true);
    } catch { finish(); }
  }
  return {
    arm(heard: (detected: boolean) => void) {
      if (closed) return;
      cancel();
      waiting = heard;
      if (context.state !== 'running') return finish();
      try {
        if (!source) {
          analyser = context.createAnalyser();
          analyser.fftSize = samples.length;
          source = context.createMediaStreamSource(performer);
          source.connect(analyser);
        }
        interval = setInterval(sample, 20);
        // A quiet track or an unreliable analyser must never freeze a pose.
        timeout = setTimeout(finish, 1800 + delayMs());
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
