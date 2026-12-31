export const maxDelay = 1500;

// One 25 fps video frame. Give the visible articulation a small head start
// when aligning energy peaks. Manual offsets are always literal.
export const speechLeadIn = 40;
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
  function nativeAudio(enabled: boolean) {
    // Only reconnect the native track for the audio fallback. Never stop
    // the remote track, which belongs to the LiveKit session.
    const picture = video.srcObject as MediaStream | null;
    if (picture && picture !== stream) {
      for (const track of stream.getAudioTracks()) {
        if (enabled && !picture.getAudioTracks().includes(track)) picture.addTrack(track);
        if (!enabled && picture.getAudioTracks().includes(track)) picture.removeTrack(track);
      }
    }
    video.muted = enabled ? originalMute : true;
  }
  function disconnect() {
    source?.disconnect();
    delay?.disconnect();
    source = delay = undefined;
  }
  function route() {
    // Switching to native playout at zero also changes WebRTC buffering.
    // Keep calls and previews on the same clock across slider adjustments.
    if (preview || (context.state === 'running' && !originalMute)) {
      try {
        if (!delay) {
          source = context.createMediaStreamSource(stream);
          delay = context.createDelay(maxDelay / 1000);
          delay.delayTime.value = requested / 1000;
          source.connect(delay);
          nativeAudio(false);
          delay.connect(context.destination);
        } else {
          delay.delayTime.value = requested / 1000;
        }
        return;
      } catch (error) {
        disconnect();
        if (preview) throw error;
        nativeAudio(true);
        // Keep an ordinary call audible if the device cannot apply the delay.
        return;
      }
    }
    disconnect();
    nativeAudio(true);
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
