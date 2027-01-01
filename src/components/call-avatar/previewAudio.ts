// Match a Web Audio sample to the performance clock used by the video frames.
export function audioPresentationTime(ctx: BaseAudioContext, seconds: number) {
  const stamp = (ctx as AudioContext).getOutputTimestamp?.();
  return stamp?.performanceTime && stamp.contextTime !== undefined
    ? stamp.performanceTime + (seconds - stamp.contextTime) * 1000
    : performance.now() + (seconds - ctx.currentTime) * 1000;
}

// Inspect only the generated greeting. Both analysers share one audio clock.
// Never infer success or the offset from the position of the slider.
export function observeAudio(input: AudioNode, output: AudioNode, onLevel?: (time: number, level: number) => void) {
  const ctx = input.context;
  const data = new Float32Array(4096);
  function tap(node: AudioNode) {
    const analyser = ctx.createAnalyser();
    analyser.fftSize = data.length;
    node.connect(analyser);
    return analyser;
  }
  const before = tap(input);
  const after = tap(output);
  let start: number | undefined;
  let end: number | undefined;
  function onset(node: AnalyserNode) {
    const now = ctx.currentTime;
    node.getFloatTimeDomainData(data);
    const index = data.findIndex(value => Math.abs(value) > 0.004);
    if (index >= 0) return now - (data.length - index) / ctx.sampleRate;
  }
  return {
    sample() {
      if (onLevel) {
        // Put the undelayed signal on the video presentation clock, including
        // queued device audio when the browser exposes the output timestamp.
        before.getFloatTimeDomainData(data);
        const count = Math.min(data.length, Math.round(ctx.sampleRate * .03));
        let sum = 0;
        for (let i = data.length - count; i < data.length; i++) sum += data[i] ** 2;
        const at = audioPresentationTime(ctx, ctx.currentTime);
        onLevel(at - 500 * count / ctx.sampleRate, Math.sqrt(sum / count));
      }
      if (end !== undefined) return;
      start ??= onset(before);
      end = onset(after);
      if (end !== undefined) return audioPresentationTime(ctx, end);
    },
    measured() {
      if (start !== undefined && end !== undefined && end >= start)
        return Math.round((end - start) * 1000);
    },
    close() {
      // The speaker may already have been disconnected by an interruption.
      try { input.disconnect(before); } catch { /* already released */ }
      try { output.disconnect(after); } catch { /* already released */ }
    },
  };
}

export function delayReport(measured: number | undefined, requested: number) {
  if (measured === undefined) return 'Couldn’t measure audio delay';
  if (Math.abs(measured - requested) > 3)
    return 'Audio delay mismatch · ' + measured + ' ms measured, ' + requested + ' ms set';
  return 'Audio delay · ' + measured + ' ms measured';
}
