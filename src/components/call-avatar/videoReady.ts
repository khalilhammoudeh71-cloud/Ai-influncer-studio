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

type Quality = 'low' | 'medium' | 'high';
type Subscription = {
  quality: (quality: Quality) => void;
  enabled: (enabled: boolean) => void;
};

// Watch presented video independently of the face tracker and audio clock.
// The subscription is video-only. Never reopen a paid room to refresh it.
export function watchVideoDelivery(
  video: HTMLVideoElement,
  subscription: Subscription,
  now = () => performance.now(),
) {
  const preferred = () => Math.max(video.clientWidth, video.clientHeight) > 480 ? 'high' : 'medium';
  let quality: Quality = preferred();
  subscription.quality(quality);
  let last = now(), stableSince = last, lastMedia = -1;
  let handle: number | undefined;
  let pausedAt: number | undefined;
  let stalls = 0, stalled = false, refreshed = false, hidden = false;
  let lastRefresh = -Infinity;
  function select(next: Quality) {
    if (quality === next) return;
    subscription.quality(next);
    quality = next;
  }
  function advance(stamp: number) {
    if (stamp === lastMedia) return;
    lastMedia = stamp;
    last = now();
    if (stalled) stableSince = last;
    stalled = refreshed = false;
  }
  const frame: VideoFrameRequestCallback = (_, { mediaTime }) => {
    advance(mediaTime);
    handle = video.requestVideoFrameCallback(frame);
  };
  if (typeof video.requestVideoFrameCallback === 'function') {
    handle = video.requestVideoFrameCallback(frame);
  }
  function check() {
    const time = now();
    if (pausedAt !== undefined) {
      if (time - pausedAt < 120) return;
      subscription.enabled(true);
      pausedAt = undefined;
    }
    const doc = video.ownerDocument;
    if (doc?.hidden && doc.pictureInPictureElement !== video) {
      hidden = true;
      return;
    }
    if (hidden) {
      last = stableSince = time;
      hidden = stalled = refreshed = false;
    }
    if (handle === undefined) {
      const stats = video.getVideoPlaybackQuality?.();
      if (!stats) return;
      advance(stats.totalVideoFrames - stats.droppedVideoFrames);
    }
    const gap = time - last;
    // Ask for a smaller layer while there is still time to recover before
    // the half-second reporting threshold. Don't reset the stream here.
    if (gap >= 320 && quality !== 'low') {
      stableSince = time;
      select('low');
    }
    if (gap < 500) {
      if (time - stableSince >= 12000 || (quality === 'high' && preferred() === 'medium')) {
        select(preferred());
      }
      return;
    }
    if (!stalled) {
      stalled = true;
      stalls++;
    }
    // Give the lower layer a chance to arrive before requesting a fresh
    // video subscription update. Rate-limit resets during sustained loss.
    if (gap >= 1400 && !refreshed && time - lastRefresh >= 8000) {
      subscription.enabled(false);
      pausedAt = lastRefresh = time;
      refreshed = true;
    }
  }
  return {
    check,
    get stalls() { return stalls; },
    get stalled() { return stalled; },
    close() {
      if (handle !== undefined) video.cancelVideoFrameCallback(handle);
      if (pausedAt !== undefined) subscription.enabled(true);
      pausedAt = undefined;
    },
  };
}
