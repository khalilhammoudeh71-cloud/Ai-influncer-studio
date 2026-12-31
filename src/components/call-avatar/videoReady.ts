// An audio track can advance currentTime while the browser is still showing
// the first frame. Prefer timestamps from frames submitted to the compositor.
export function onVideoAdvancing(video: HTMLVideoElement, ready: () => void) {
  let first: number | undefined;
  let handle: number | undefined;
  let stopped = false;
  function cancel() {
    stopped = true;
    if (handle !== undefined) video.cancelVideoFrameCallback(handle);
    video.removeEventListener('timeupdate', onTimeUpdate);
  }
  function sample(time: number) {
    if (stopped || !video.videoWidth || !video.videoHeight || video.readyState < 2) return;
    if (first === undefined) first = time;
    if (time > first) {
      cancel();
      ready();
    }
  }
  const frame: VideoFrameRequestCallback = (_, { mediaTime }) => {
    handle = undefined;
    sample(mediaTime);
    if (!stopped) handle = video.requestVideoFrameCallback(frame);
  };
  function onTimeUpdate() {
    sample(video.currentTime);
  }
  if (typeof video.requestVideoFrameCallback === 'function') {
    handle = video.requestVideoFrameCallback(frame);
  } else {
    video.addEventListener('timeupdate', onTimeUpdate);
  }
  return cancel;
}
