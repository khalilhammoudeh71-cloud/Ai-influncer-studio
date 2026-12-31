export const maxDelay = 500;
export function voiceDelay(ms: number) {
  return Number.isFinite(ms) && ms >= 0 && ms <= maxDelay ? ms : 0;
}

// Delay only the sound returned with the rendered video. Delaying the input
// to the renderer would just shift both tracks by the same amount.
export function avatarSpeaker(
  video: HTMLVideoElement, stream: MediaStream, context: AudioContext, mode: 'call' | 'preview' = 'call',
) {
  const originalMute = video.muted;
  const preview = mode === 'preview';
  let requested = 0;
  let source: MediaStreamAudioSourceNode | undefined;
  let delay: DelayNode | undefined;
  function disconnect() {
    source?.disconnect();
    delay?.disconnect();
    source = delay = undefined;
  }
  function route() {
    // Keep the preview on a single clock, including at zero and when
    // switching output devices. A native fallback would bypass the meter.
    if (preview || (requested && context.state === 'running' && !originalMute)) {
      try {
        if (!delay) {
          source = context.createMediaStreamSource(stream);
          delay = context.createDelay(1);
          delay.delayTime.value = requested / 1000;
          source.connect(delay);
          video.muted = true;
          delay.connect(context.destination);
        } else {
          delay.delayTime.value = requested / 1000;
        }
        return;
      } catch (error) {
        disconnect();
        video.muted = originalMute;
        if (preview) throw error;
        // Keep an ordinary call audible if the device cannot apply the delay.
        return;
      }
    }
    disconnect();
    video.muted = originalMute;
  }
  if (!preview) context.addEventListener('statechange', route);
  return {
    set(ms: number) {
      requested = voiceDelay(ms);
      route();
    },
    applied: () => delay ? requested : 0,
    path: () => source && delay ? { input: source, output: delay } : undefined,
    flush() {
      if (!delay) return;
      disconnect();
      route();
    },
    close() {
      context.removeEventListener('statechange', route);
      disconnect();
      video.muted = originalMute;
    },
  };
}
