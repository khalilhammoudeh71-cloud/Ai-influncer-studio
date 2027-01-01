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

// Increasing delay moves the read position backwards. Silence just the
// samples already played, even during a rapid drag. Keep the same clock
// and queue so speech awaiting its first playback isn't thrown away.
export function speechDelay(context: AudioContext, initialMs: number) {
  const input = context.createDelay(maxDelay / 1000);
  const output = context.createGain();
  let applied = voiceDelay(initialMs);
  let resumeAt = 0;
  input.delayTime.value = applied / 1000;
  input.connect(output);
  return {
    input, output,
    applied: () => applied,
    set(ms: number) {
      const next = voiceDelay(ms);
      if (next === applied) return;
      const now = context.currentTime;
      resumeAt = Math.max(now, resumeAt) + (next - applied) / 1000;
      // Schedule the jump and the gate on the same render clock.
      output.gain.cancelScheduledValues(now);
      output.gain.setValueAtTime(resumeAt > now ? 0 : 1, now);
      input.delayTime.setValueAtTime(next / 1000, now);
      if (resumeAt > now) output.gain.setValueAtTime(1, resumeAt);
      applied = next;
    },
    disconnect() {
      input.disconnect();
      output.disconnect();
    },
  };
}

// Delay only the sound returned with the rendered video. Delaying the input
// to the renderer would just shift both tracks by the same amount.
export function avatarSpeaker(
  video: HTMLVideoElement, stream: MediaStream, context: AudioContext, mode: 'call' | 'preview' = 'call',
  originalMute = video.muted,
) {
  const originalStream = video.srcObject as MediaStream | null;
  const pairedAtStart = originalStream?.getAudioTracks().length;
  const preview = mode === 'preview';
  let paired = true;
  let interrupted = false;
  const waiters = new Set<(ready: boolean) => void>();
  let requested = 0;
  let source: MediaStreamAudioSourceNode | undefined;
  let delay: ReturnType<typeof speechDelay> | undefined;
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
    source = undefined;
    delay = undefined;
  }
  function route() {
    // A remote track can already have decoded samples waiting in the
    // element. Silence both playback paths until new reply audio arrives.
    if (interrupted) {
      video.muted = true;
      disconnect();
      return;
    }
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
          delay = speechDelay(context, requested);
          source.connect(delay.input);
          nativeAudio(false);
          delay.output.connect(context.destination);
        } else {
          delay.set(requested);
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
    path: () => source && delay ? { input: source, output: delay.output } : undefined,
    whenReady(signal: AbortSignal) {
      if (signal.aborted || !interrupted) return Promise.resolve(!signal.aborted);
      // A typed turn can interrupt an old speaker before the replacement
      // is available. Never attach the analyser to a disconnected output.
      return new Promise<boolean>(resolve => {
        const cancel = () => finish(false);
        const timer = setTimeout(cancel, 5000);
        function finish(ready: boolean) {
          clearTimeout(timer);
          signal.removeEventListener('abort', cancel);
          waiters.delete(finish);
          resolve(ready);
        }
        waiters.add(finish);
        signal.addEventListener('abort', cancel, {once:true});
      });
    },
    interrupt() {
      interrupted = true;
      route();
    },
    resume() {
      if (!interrupted) return;
      interrupted = false;
      route();
      for (const finish of waiters) finish(true);
    },
    close() {
      for (const finish of waiters) finish(false);
      context.removeEventListener('statechange', route);
      disconnect();
      video.muted = originalMute;
    },
  };
}
