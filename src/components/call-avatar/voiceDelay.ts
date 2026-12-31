export const maxDelay = 1500;

// Two 25 fps video frames. Give the visible articulation a small head start
// when aligning energy peaks. Manual offsets are always literal.
export const speechLeadIn = 80;
export function voiceDelay(ms: number) {
  return Number.isFinite(ms) && ms >= 0 && ms <= maxDelay ? ms : 0;
}

// Prefer the browser's incoming WebRTC stream if it already contains
// exactly the selected performer's pair, never an extra participant.
export function pairedPlaybackStream(selected: MediaStream, remote?: MediaStream) {
  if (!remote) return selected;
  const tracks = remote.getTracks();
  const wanted = selected.getTracks();
  return wanted.length === 2 && tracks.length === 2 && wanted.every(track => tracks.includes(track))
    ? remote : selected;
}

// Delay only the sound returned with the rendered video. Delaying the input
// to the renderer would just shift both tracks by the same amount.
export function avatarSpeaker(
  video: HTMLVideoElement, stream: MediaStream, context: AudioContext, mode: 'call' | 'preview' = 'call',
) {
  const originalMute = video.muted;
  const originalStream = video.srcObject as MediaStream | null;
  const pairedAtStart = originalStream?.getAudioTracks().length;
  const preview = mode === 'preview';
  let paired = true;
  let requested = 0;
  let source: MediaStreamAudioSourceNode | undefined;
  let delay: DelayNode | undefined;
  function nativeAudio(enabled: boolean) {
    // Keep the remote stream intact when changing playback modes. Never stop
    // the remote track, which belongs to the LiveKit session.
    const picture = video.srcObject as MediaStream | null;
    // The SDK owns an incoming stream. Mute the element when opting into
    // Web Audio and only change tracks on an app-created video-only view.
    if (picture && picture !== stream && !(picture === originalStream && pairedAtStart)) {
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
    if (paired) {
      disconnect();
      nativeAudio(true);
      return;
    }
    // An explicit adjustment keeps the same audio clock across slider changes.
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
    original() {
      paired = true;
      route();
    },
    set(ms: number) {
      paired = false;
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
