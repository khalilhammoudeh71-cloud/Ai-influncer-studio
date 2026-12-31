export const maxDelay = 500;
export function voiceDelay(ms: number) {
  return Number.isFinite(ms) && ms >= 0 && ms <= maxDelay ? ms : 0;
}

// Delay only the sound returned with the rendered video. Delaying the input
// to the renderer would just shift both tracks by the same amount.
export function avatarSpeaker(video: HTMLVideoElement, stream: MediaStream, context: AudioContext) {
  const originalMute = video.muted;
  let requested = 0;
  let source: MediaStreamAudioSourceNode | undefined;
  let delay: DelayNode | undefined;
  function disconnect() {
    source?.disconnect();
    delay?.disconnect();
    source = delay = undefined;
  }
  function route() {
    if (requested && context.state === 'running' && !originalMute) {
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
      } catch {
        // Device or context unavailable. Keep the native player audible.
      }
    }
    disconnect();
    video.muted = originalMute;
  }
  context.addEventListener('statechange', route);
  return {
    set(ms: number) {
      requested = voiceDelay(ms);
      route();
    },
    applied: () => delay ? requested : 0,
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
